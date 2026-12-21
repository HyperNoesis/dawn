"""Stand-in for the Modal GPU service, for tests only. Runs the REAL gpu/export_api.py (auth, limits, job API) with a fake renderer:
instead of BiRefNet it draws a soft white disc moving across a black grey video, same size and length as the upload, so a test can check where the matte is.
  python3 tests/gpu_standin_server.py [port]   env: TOKEN (default tok123), FAIL=1 makes every job fail, SLOW=seconds delays the render (default 1.5)"""
import os, sys, json, subprocess, tempfile, threading, time
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "gpu"))
import uvicorn, export_api

def probe(p):
    o = json.loads(subprocess.check_output(["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height:format=duration", "-of", "json", p]))
    return int(o["streams"][0]["width"]), int(o["streams"][0]["height"]), float(o["format"]["duration"])

class Store:
    jobs_dir = tempfile.mkdtemp(prefix="gpustandin-")
    def __init__(self): self.d = {}; self.cancelled = []
    def reload(self): pass
    def commit(self): pass
    def get(self, k): return self.d.get(k)
    def put(self, k, v): self.d[k] = v
    def delete(self, k): self.d.pop(k, None)
    def cancel(self, c): self.cancelled.append(c)
    def spawn(self, job_id, opts):
        def work():
            slow = float(os.environ.get("SLOW", "1.5")); time.sleep(0.3); self.d[job_id] = {**self.d.get(job_id, {}), "status": "running"}; time.sleep(slow)
            if os.environ.get("FAIL"): self.d[job_id] = {**self.d.get(job_id, {}), "status": "error", "error": "export failed: out of memory"}; return
            d = os.path.join(self.jobs_dir, job_id); w, h, dur = probe(os.path.join(d, "in.mp4")); w -= w % 2; h -= h % 2
            expr = "255*clip((%f*H-hypot(X-W/2-0.25*W*sin(T*2),Y-H/2))/(0.04*H),0,1)" % 0.3
            subprocess.check_call(["ffmpeg", "-y", "-v", "error", "-f", "lavfi", "-i", "color=black:s=%dx%d:r=30:d=%f,format=gray,geq=lum='%s'" % (w, h, dur, expr), "-pix_fmt", "yuv420p", "-c:v", "libx264", "-crf", "12", "-g", os.environ.get("GOP", "12"), "-bf", "0", os.path.join(d, "out.mp4")])
            self.d[job_id] = {**self.d.get(job_id, {}), "status": "done"}
        threading.Thread(target=work, daemon=True).start(); return "fc"
app = export_api.build_app(dict(token=os.environ.get("TOKEN", "tok123"), allow_origin="*", max_mb=60, max_seconds=30, daily_cap=50, default_scene="interview-studio", plain_http=True), Store())
uvicorn.run(app, host="127.0.0.1", port=int(sys.argv[1]) if len(sys.argv) > 1 else 8801, log_level="warning")
