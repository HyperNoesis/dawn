import random, re, tempfile
import spaces, torch, gradio as gr
from diffusers import WanPipeline, AutoencoderKLWan, UniPCMultistepScheduler
from diffusers.utils import export_to_video

MODEL = "FastVideo/FastWan2.2-TI2V-5B-FullAttn-Diffusers"
vae = AutoencoderKLWan.from_pretrained(MODEL, subfolder="vae", torch_dtype=torch.float32)
pipe = WanPipeline.from_pretrained(MODEL, vae=vae, torch_dtype=torch.bfloat16)
pipe.scheduler = UniPCMultistepScheduler.from_config(pipe.scheduler.config, flow_shift=8.0)
pipe.to("cuda")

SIZES = {"wide": (832, 480), "tall": (480, 832), "square": (640, 640)}
STEPS = {"fast": 3, "better": 6}
# basic first filter only; extend it, including with local-language words
BLOCKED = re.compile(r"\b(nude|nudes|naked|nsfw|porn\w*|sex|sexual|sexy|gore|beheading|suicide|self[- ]harm)\b", re.I)

def check(seconds, shape, detail):
    if int(seconds) not in (2, 3, 4, 5) or shape not in SIZES or detail not in STEPS:
        raise gr.Error("Invalid setting")

def gpu_time(prompt, seconds, shape, detail, seed):
    # first guess; tune from real run times in the logs
    return 20 + int(seconds) * (6 if detail == "fast" else 10)

@spaces.GPU(duration=gpu_time)
def generate(prompt, seconds, shape, detail, seed):
    check(seconds, shape, detail)
    prompt = (prompt or "").strip()[:500]
    if not prompt:
        raise gr.Error("Empty prompt")
    if BLOCKED.search(prompt):
        raise gr.Error("blocked")
    seed = int(seed) if int(seed) >= 0 else random.randint(0, 2**31 - 1)
    w, h = SIZES[shape]
    frames = pipe(prompt=prompt, width=w, height=h, num_frames=int(seconds) * 24 + 1,
                  num_inference_steps=STEPS[detail], guidance_scale=1.0,
                  generator=torch.Generator("cuda").manual_seed(seed)).frames[0]
    path = tempfile.NamedTemporaryFile(suffix=".mp4", delete=False).name
    export_to_video(frames, path, fps=24)
    return path

gr.Interface(generate,
    [gr.Textbox(), gr.Number(value=3), gr.Textbox(value="wide"),
     gr.Textbox(value="fast"), gr.Number(value=-1)],
    gr.Video(), api_name="generate", delete_cache=(3600, 3600)).queue(max_size=40).launch()
