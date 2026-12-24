# Video generator: handoff plan (tag: video-generator)

Written 2026-12-24. Read this first. Work on the `editor` branch only; leave `main` alone.

## Goal
The owner wants to use a free video model himself (phone only, Redmi-class Android), then train it, then connect it to Genesis.

## What exists
- In the editor: **AI video** tool, `genesis/js/ed/s72-aivideo.js`. Wan 2.1 T2V 1.3B (Apache-2.0) on the user's own WebGPU via `vendor/diffusers`. 6.7 GB download. Tested with a stand-in only; unlikely to run on a phone.
- Kaggle route: `genesis/tools/video-generator/genesis-wan-kaggle.ipynb` (Python diffusers on free T4 GPUs). Syntax checked only, never run on Kaggle.

## Status of the owner
Kaggle account open with a new, empty notebook (24 Dec, 09:33). Notebook not yet imported or run.

## Steps
1. Kaggle: verify phone number; File > Import Notebook (upload the .ipynb); Accelerator GPU T4 x2; Internet on.
2. Run All. Fix any errors he sends. Start with 2 seconds, then 5.
3. Only once generation works: train a small **LoRA** (a style or character add-on), not the whole model.
   - Candidate trainer: kohya-ss/musubi-tuner (supports Wan 2.1). Check its current docs, licence and T4 memory needs before writing a notebook. Not tried.
   - Data: roughly 15 to 30 pictures or short clips he owns or has permission to use, each with a .txt caption sharing one trigger word.
   - Cache latents and text outputs first, train at low resolution, save checkpoints often, and save them as a Kaggle Dataset (sessions are temporary).
   - Do not use the CausVid LoRA or other non-commercial weights in the product.
4. Connect Genesis to a GPU endpoint so the phone only sends words. Kaggle is for personal testing, not for serving users; that needs a paid GPU service. Ask before spending money.

## Also open
F551 image to video, F580 ProRes, F616 live co-editing. Real lip-sync model and real AI video generation are still unverified. See `docs/editor/PROGRESS.md`.
