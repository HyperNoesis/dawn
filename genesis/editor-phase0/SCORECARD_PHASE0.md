# Phase 0 scorecard (Part 3 baseline)

Automated rows were measured in this repo on a cloud container (not a phone). Phone rows are blank on purpose: they need a real low-end Android phone and the same footage in CapCut.

| Measure | Genesis (this build) | CapCut, same phone | Note |
|---|---|---|---|
| Edit latency, 1000-clip project (command dispatch with validation) | ~12 ms (container) | n/a | budget: no main-thread task over 50 ms; re-measure on phone |
| Golden-frame error, WebGL2 vs CPU reference (6 scenes) | worst 1/255 | n/a | 16-bit float pipeline |
| 10-minute export plan: segments / peak memory held by sink | 300 / one segment | n/a | proves memory stays flat; real encode not measured |
| Frame-exact seek, random 500 seeks (mock GOP 30) | 500 / 500 exact | n/a | real decoder on phone still to do |
| Migration: 5 fixtures open identically | 5 / 5 | n/a | swap in real projects |
| Cold start to editable | | | phone |
| Scrub smoothness (dropped frames) | | | phone |
| 4K 10-minute export time and success | | | phone |
| Memory after 10 minutes of editing | | | phone (budget 600 MB on 4 GB) |
