package app.genesis.studio;

import android.content.res.AssetManager;
import android.util.Base64;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import org.tensorflow.lite.Interpreter;
import org.tensorflow.lite.gpu.GpuDelegate;

import java.io.InputStream;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Native MODNet matting for Genesis (LiteRT / TensorFlow Lite Interpreter API).
 *
 * The web app sends one 256x256 RGB frame per call; this plugin runs MODNet on the phone's GPU (with a CPU twin as a safe alternative),
 * and returns a 256x256 alpha mask. On load() it times BOTH the GPU and the CPU interpreter on this very phone and keeps the faster one,
 * then reports both timings so Diagnostics shows whether the GPU really helped.
 *
 * Model: assets/models/modnet_256.tflite = the repo's modnet.onnx converted with onnx2tf at a fixed 1x3x256x256 input.
 * It is NHWC float32 in [-1, 1], ((x - 127.5) / 127.5), output NHWC float32 alpha in [0, 1] (the sigmoid is inside the model).
 * Output matched the ONNX model to 8e-6 on a test tensor (CPU, Python).
 *
 * All interpreter work runs on ONE background thread: a GPU delegate must be used on the thread that created it.
 */
@CapacitorPlugin(name = "GenesisMatting")
public class GenesisMattingPlugin extends Plugin {
    private static final int SIZE = 256;
    private static final String MODEL = "models/modnet_256.tflite";

    private final ExecutorService exec = Executors.newSingleThreadExecutor();
    private Interpreter interpreter;
    private GpuDelegate gpuDelegate;
    private String delegateName = "none";
    private String loadNote = "";
    private double gpuMs = -1, cpuMs = -1;
    private ByteBuffer input;
    private ByteBuffer output;

    private ByteBuffer readModel() throws Exception {
        AssetManager am = getContext().getAssets();
        try (InputStream in = am.open(MODEL)) {
            // InputStream.readAllBytes() needs Android 13; read in chunks so Android 7+ phones work.
            java.io.ByteArrayOutputStream out = new java.io.ByteArrayOutputStream(in.available() + 1024);
            byte[] chunk = new byte[1 << 16];
            int n;
            while ((n = in.read(chunk)) > 0) out.write(chunk, 0, n);
            byte[] bytes = out.toByteArray();
            ByteBuffer bb = ByteBuffer.allocateDirect(bytes.length).order(ByteOrder.nativeOrder());
            bb.put(bytes);
            bb.rewind();
            return bb;
        }
    }

    private double time(Interpreter it) {
        // 1 warm-up (GPU compiles its kernels on the first run) then the median of 5.
        run(it);
        double[] t = new double[5];
        for (int i = 0; i < t.length; i++) {
            long t0 = System.nanoTime();
            run(it);
            t[i] = (System.nanoTime() - t0) / 1e6;
        }
        java.util.Arrays.sort(t);
        return t[t.length / 2];
    }

    private void run(Interpreter it) {
        input.rewind();
        output.rewind();
        it.run(input, output);
    }

    @PluginMethod
    public void load(final PluginCall call) {
        exec.execute(() -> {
            try {
                if (interpreter != null) {
                    call.resolve(info(true));
                    return;
                }
                input = ByteBuffer.allocateDirect(SIZE * SIZE * 3 * 4).order(ByteOrder.nativeOrder());
                output = ByteBuffer.allocateDirect(SIZE * SIZE * 4).order(ByteOrder.nativeOrder());
                // Mid-grey frame for the timing runs (a real image is not needed to measure speed).
                for (int i = 0; i < SIZE * SIZE * 3; i++) input.putFloat(0.0f);

                ByteBuffer model = readModel();

                Interpreter cpu = null;
                Interpreter gpu = null;
                StringBuilder note = new StringBuilder();

                try {
                    Interpreter.Options o = new Interpreter.Options();
                    o.setNumThreads(Math.max(2, Math.min(4, Runtime.getRuntime().availableProcessors() - 1)));
                    cpu = new Interpreter(model, o);
                    cpuMs = time(cpu);
                } catch (Throwable t) {
                    note.append("cpu failed: ").append(t).append("; ");
                    cpu = null;
                }

                try {
                    // Try the GPU on every phone, not only ones on Google's allow-list: many Mali phones are missing from that list but work.
                    GpuDelegate.Options go = new GpuDelegate.Options();
                    go.setPrecisionLossAllowed(true); // fp16 maths inside the GPU: much faster, plenty for a mask
                    gpuDelegate = new GpuDelegate(go);
                    Interpreter.Options o = new Interpreter.Options();
                    o.addDelegate(gpuDelegate);
                    gpu = new Interpreter(model, o);
                    gpuMs = time(gpu);
                } catch (Throwable t) {
                    note.append("gpu failed: ").append(t).append("; ");
                    if (gpu != null) { try { gpu.close(); } catch (Throwable ignore) { } }
                    gpu = null;
                    if (gpuDelegate != null) { try { gpuDelegate.close(); } catch (Throwable ignore) { } gpuDelegate = null; }
                }

                if (gpu != null && (cpu == null || gpuMs <= cpuMs)) {
                    interpreter = gpu;
                    delegateName = "gpu";
                    if (cpu != null) cpu.close();
                } else if (cpu != null) {
                    interpreter = cpu;
                    delegateName = "cpu";
                    if (gpu != null) {
                        gpu.close();
                        if (gpuDelegate != null) { try { gpuDelegate.close(); } catch (Throwable ignore) { } gpuDelegate = null; }
                    }
                } else {
                    call.reject("No LiteRT interpreter could start. " + note);
                    return;
                }
                loadNote = note.toString();
                call.resolve(info(true));
            } catch (Throwable t) {
                call.reject("Native matting failed to load: " + t);
            }
        });
    }

    private JSObject info(boolean ok) {
        JSObject r = new JSObject();
        r.put("ok", ok);
        r.put("delegate", delegateName);
        r.put("gpuMs", gpuMs);
        r.put("cpuMs", cpuMs);
        r.put("size", SIZE);
        r.put("note", loadNote);
        return r;
    }

    /** rgb: base64 of SIZE*SIZE*3 bytes (R,G,B per pixel, row-major). Returns mask: base64 of SIZE*SIZE bytes (alpha 0..255). */
    @PluginMethod
    public void segment(final PluginCall call) {
        final String b64 = call.getString("rgb");
        exec.execute(() -> {
            try {
                if (interpreter == null) { call.reject("Native matting is not loaded."); return; }
                if (b64 == null) { call.reject("Missing rgb."); return; }
                byte[] rgb = Base64.decode(b64, Base64.DEFAULT);
                if (rgb.length != SIZE * SIZE * 3) { call.reject("Expected " + (SIZE * SIZE * 3) + " bytes, got " + rgb.length); return; }
                input.rewind();
                for (int i = 0; i < rgb.length; i++) input.putFloat((rgb[i] & 0xFF) / 127.5f - 1.0f);
                long t0 = System.nanoTime();
                run(interpreter);
                double ms = (System.nanoTime() - t0) / 1e6;
                output.rewind();
                byte[] alpha = new byte[SIZE * SIZE];
                for (int i = 0; i < alpha.length; i++) {
                    float v = output.getFloat();
                    alpha[i] = (byte) (v <= 0f ? 0 : v >= 1f ? 255 : (int) (v * 255f + 0.5f));
                }
                JSObject r = new JSObject();
                r.put("mask", Base64.encodeToString(alpha, Base64.NO_WRAP));
                r.put("inferMs", ms);
                call.resolve(r);
            } catch (Throwable t) {
                call.reject("Native segmentation failed: " + t);
            }
        });
    }

    @Override
    protected void handleOnDestroy() {
        try { if (interpreter != null) interpreter.close(); } catch (Throwable ignore) { }
        try { if (gpuDelegate != null) gpuDelegate.close(); } catch (Throwable ignore) { }
        exec.shutdownNow();
        super.handleOnDestroy();
    }
}
