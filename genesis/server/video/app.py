"""Genesis hosted text-to-video API: Wan 2.1 T2V 1.3B on Modal.

The model weights are downloaded and cached on the server-side Modal Volume.
Browsers send only a short prompt and their signed-in Supabase access token.
A server-side Supabase secret links each Modal FunctionCall to its owner.
"""
import os

import modal

MODEL = "Wan-AI/Wan2.1-T2V-1.3B-Diffusers"
SUPABASE_SECRET_NAME = "genesis-video-api"

app = modal.App("genesis-video")
model_cache = modal.Volume.from_name("genesis-video-models", create_if_missing=True)
supabase_secret = modal.Secret.from_name(SUPABASE_SECRET_NAME)

base_image = modal.Image.debian_slim(python_version="3.11")
gpu_image = (
    base_image
    .pip_install(
        "torch",
        "diffusers",
        "transformers",
        "accelerate",
        "ftfy",
        "imageio",
        "imageio-ffmpeg",
    )
    .env({"HF_HOME": "/models"})
)
api_image = base_image.pip_install("fastapi[standard]", "httpx")


@app.cls(
    gpu="L4",
    image=gpu_image,
    volumes={"/models": model_cache},
    timeout=900,
    scaledown_window=120,
    max_containers=1,
)
class Wan:
    @modal.enter()
    def load(self):
        import torch
        from diffusers import AutoencoderKLWan, WanPipeline

        vae = AutoencoderKLWan.from_pretrained(
            MODEL,
            subfolder="vae",
            torch_dtype=torch.float32,
        )
        self.pipe = WanPipeline.from_pretrained(
            MODEL,
            vae=vae,
            torch_dtype=torch.bfloat16,
        )
        self.pipe.enable_model_cpu_offload()
        model_cache.commit()

    @modal.method()
    def make(self, prompt: str) -> bytes:
        from diffusers.utils import export_to_video

        frames = self.pipe(
            prompt=prompt,
            height=480,
            width=832,
            num_frames=33,
            num_inference_steps=20,
            guidance_scale=5.0,
        ).frames[0]
        output_path = "/tmp/genesis-video.mp4"
        export_to_video(frames, output_path, fps=16)
        with open(output_path, "rb") as video_file:
            return video_file.read()


@app.function(image=api_image, secrets=[supabase_secret], timeout=120)
@modal.asgi_app()
def api():
    import httpx
    from fastapi import FastAPI, Header, HTTPException, Response
    from fastapi.middleware.cors import CORSMiddleware

    supabase_url = os.environ.get("SUPABASE_URL", "").rstrip("/")
    anon_key = os.environ.get("SUPABASE_ANON_KEY", "")
    service_role_key = os.environ.get("SUPABASE_SERVICE_ROLE_KEY", "")
    allowed_origins = [
        item.strip()
        for item in os.environ.get(
            "GENESIS_VIDEO_ALLOWED_ORIGINS",
            "https://hypernoesis.github.io,https://localhost,capacitor://localhost,http://localhost:8080",
        ).split(",")
        if item.strip()
    ]

    if not supabase_url or not anon_key or not service_role_key:
        raise RuntimeError("Genesis video API is missing its Supabase configuration.")

    web = FastAPI(title="Genesis Video API", version="1.0.0")
    web.add_middleware(
        CORSMiddleware,
        allow_origins=allowed_origins,
        allow_methods=["GET", "POST", "OPTIONS"],
        allow_headers=["Authorization", "Content-Type"],
    )

    def require_user(authorization: str):
        if not authorization or not authorization.lower().startswith("bearer "):
            raise HTTPException(401, "Sign in to Genesis first.")

        try:
            response = httpx.get(
                f"{supabase_url}/auth/v1/user",
                headers={"apikey": anon_key, "Authorization": authorization},
                timeout=15,
            )
        except httpx.HTTPError:
            raise HTTPException(503, "Genesis sign-in could not be checked. Try again.")

        if response.status_code != 200:
            raise HTTPException(401, "Your Genesis session has expired. Sign in again.")

        user_id = response.json().get("id")
        if not user_id:
            raise HTTPException(401, "Sign in to Genesis first.")
        return user_id

    def service_headers():
        return {
            "apikey": service_role_key,
            "Authorization": f"Bearer {service_role_key}",
            "Content-Type": "application/json",
        }

    def read_error(response, fallback):
        try:
            payload = response.json()
            return payload.get("message") or payload.get("details") or fallback
        except Exception:
            return fallback

    @web.get("/health")
    def health():
        return {"ok": True, "model": MODEL, "generation": "hosted"}

    @web.post("/start")
    def start(body: dict, authorization: str = Header(default="")):
        user_id = require_user(authorization)
        prompt = str(body.get("prompt", "")).strip()
        if not prompt:
            raise HTTPException(400, "Describe the video first.")
        if len(prompt) > 400:
            raise HTTPException(400, "Keep the description to 400 characters or fewer.")

        try:
            slot = httpx.post(
                f"{supabase_url}/rest/v1/rpc/claim_video_job",
                json={},
                headers={"apikey": anon_key, "Authorization": authorization},
                timeout=15,
            )
        except httpx.HTTPError:
            raise HTTPException(503, "Genesis could not check your video limit. Try again.")

        if slot.status_code in (401, 403):
            raise HTTPException(401, "Sign in to Genesis first.")
        if slot.status_code >= 500:
            raise HTTPException(503, "Genesis could not check your video limit. Try again.")
        if slot.status_code >= 300:
            raise HTTPException(429, read_error(slot, "Your video limit has been reached. Try again later."))

        try:
            job_id = int(slot.json())
            if job_id < 1:
                raise ValueError("Invalid job ID.")
        except (TypeError, ValueError):
            raise HTTPException(503, "Genesis could not create your video job. Try again.")

        try:
            call_id = Wan().make.spawn(prompt).object_id
        except Exception:
            raise HTTPException(502, "The video service could not start. Please try again.")

        try:
            saved = httpx.patch(
                f"{supabase_url}/rest/v1/video_jobs",
                params={"id": f"eq.{job_id}", "user_id": f"eq.{user_id}"},
                json={"modal_call_id": call_id},
                headers={**service_headers(), "Prefer": "return=representation"},
                timeout=15,
            )
        except httpx.HTTPError:
            raise HTTPException(503, "The video started, but Genesis could not save its job record.")

        if saved.status_code >= 300 or not saved.json():
            raise HTTPException(503, "The video started, but Genesis could not save its job record.")

        return {"id": str(job_id)}

    @web.get("/result/{job_id}")
    def result(job_id: str, authorization: str = Header(default="")):
        user_id = require_user(authorization)
        try:
            numeric_job_id = int(job_id)
            if numeric_job_id < 1:
                raise ValueError("Invalid job ID.")
        except ValueError:
            raise HTTPException(404, "Video job not found.")

        try:
            lookup = httpx.get(
                f"{supabase_url}/rest/v1/video_jobs",
                params={
                    "id": f"eq.{numeric_job_id}",
                    "user_id": f"eq.{user_id}",
                    "select": "modal_call_id",
                },
                headers=service_headers(),
                timeout=15,
            )
        except httpx.HTTPError:
            raise HTTPException(503, "Genesis could not check this video yet.")

        if lookup.status_code >= 300:
            raise HTTPException(503, "Genesis could not check this video yet.")
        rows = lookup.json()
        if not rows:
            raise HTTPException(404, "Video job not found.")

        call_id = rows[0].get("modal_call_id")
        if not call_id:
            return Response(status_code=202)

        try:
            video_bytes = modal.FunctionCall.from_id(call_id).get(timeout=0)
        except TimeoutError:
            return Response(status_code=202)
        except Exception:
            raise HTTPException(500, "The video could not be completed. Please try again.")

        return Response(
            content=video_bytes,
            media_type="video/mp4",
            headers={
                "Cache-Control": "private, no-store",
                "X-Content-Type-Options": "nosniff",
            },
        )

    return web
