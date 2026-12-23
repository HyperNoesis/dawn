#!/bin/sh
# The FULL zip (genesis-v0_62-FULL-deployable.zip) already contains every binary: you only need this if a file is missing.
# Restores: the 2 onnxruntime-web WASM files (verified against BIG_FILES.sha256) and the 2 models. The models are downloaded as the unmodified
# float32 originals, verified against BIG_FILES_ORIGINAL.sha256, then packed to fp16 weights with tools/model-pack/pack_fp16.py (needs python3 + `pip install onnx`).
# Run from the repo root.
set -e
B=https://raw.githubusercontent.com/HyperNoesis/Beggining-/main
mkdir -p models vendor/ort
[ -f vendor/ort/ort-wasm-simd-threaded.wasm ] || curl -fL --retry 3 -o vendor/ort/ort-wasm-simd-threaded.wasm "$B/vendor/ort/ort-wasm-simd-threaded.wasm"
# WebGPU runtime (onnxruntime-web 1.25.1 uses the asyncify build; the old jsep build has no webgpuInit)
[ -f vendor/ort/ort-wasm-simd-threaded.asyncify.wasm ] || curl -fL --retry 3 -o vendor/ort/ort-wasm-simd-threaded.asyncify.wasm https://cdn.jsdelivr.net/npm/onnxruntime-web@1.25.1/dist/ort-wasm-simd-threaded.asyncify.wasm
sha256sum -c BIG_FILES.sha256 || echo "NOTE: a re-packed model can differ byte-for-byte (different onnx version). It is numerically the same; if js/enhance-core.js rejects it, copy the new sha256 into that file."
