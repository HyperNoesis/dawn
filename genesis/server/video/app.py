"""Genesis AI video server: Wan 2.1 T2V 1.3B (Apache-2.0) on a Modal GPU. Deploy: modal deploy genesis/server/video/app.py
No secrets needed here: a caller sends their Genesis (Supabase) login token, and the database RPC claim_video_slot() decides
whether they may make a video. SUPABASE_URL and ANON are public values, the same ones the web app ships."""
import os
import modal

SUPABASE_URL = os.environ.get("SUPABASE_URL", "")
ANON = os.environ.get("SUPABASE_ANON_KEY", "")
MODEL = "Wan-AI/Wan2.1-T2V-1.3B-Diffusers"

app = modal.App("genesis-video")
cache = modal.Volume.from_name("genesis-video-models", create_if_missing=True)
base = modal.Image.debian_slim(python_version="3.11")
gpu_image = base.pip_install("torch", "diffusers", "transformers", "accelerate", "ftfy", "imageio", "imageio-ffmpeg").env({"HF_HOME": "/models"})
web_image = base.pip_install("fastapi[standard]", "httpx").env({"SUPABASE_URL": SUPABASE_URL, "SUPABASE_ANON_KEY": ANON})


@app.cls(gpu="L4", image=gpu_image, volumes={"/models": cache}, timeout=900, scaledown_window=120, max_containers=1)
class Wan:
    @modal.enter()
    def load(self):
        import torch
        from diffusers import AutoencoderKLWan, WanPipeline
        vae = AutoencoderKLWan.from_pretrained(MODEL, subfolder="vae", torch_dtype=torch.float32)
        self.pipe = WanPipeline.from_pretrained(MODEL, vae=vae, torch_dtype=torch.bfloat16)
        self.pipe.enable_model_cpu_offload()
        cache.commit()

    @modal.method()
    def make(self, prompt: str) -> bytes:
        from diffusers.utils import export_to_video
        frames = self.pipe(prompt=prompt, height=480, width=832, num_frames=33, num_inference_steps=20, guidance_scale=5.0).frames[0]
        export_to_video(frames, "/tmp/out.mp4", fps=16)
        with open("/tmp/out.mp4", "rb") as f:
            return f.read()


@app.function(image=web_image)
@modal.asgi_app()
def api():
    import httpx
    from fastapi import FastAPI, Header, HTTPException, Response
    from fastapi.middleware.cors import CORSMiddleware
    web = FastAPI()
    web.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["GET", "POST"], allow_headers=["*"])

    @web.post("/start")
    def start(body: dict, authorization: str = Header("")):
        prompt = str(body.get("prompt", "")).strip()[:400]
        if not prompt:
            raise HTTPException(400, "Describe the video first.")
        r = httpx.post(os.environ["SUPABASE_URL"] + "/rest/v1/rpc/claim_video_slot", json={},
                       headers={"apikey": os.environ["SUPABASE_ANON_KEY"], "Authorization": authorization}, timeout=15)
        if r.status_code in (401, 403):
            raise HTTPException(401, "Sign in first.")
        if r.status_code >= 300:
            raise HTTPException(429, r.json().get("message", "Video limit reached. Try tomorrow."))
        return {"id": Wan().make.spawn(prompt).object_id}

    @web.get("/result/{call_id}")
    def result(call_id: str):
        try:
            data = modal.FunctionCall.from_id(call_id).get(timeout=0)
        except TimeoutError:
            return Response(status_code=202)
        except Exception:
            raise HTTPException(500, "The video could not be made.")
        return Response(data, media_type="video/mp4")

    return web
