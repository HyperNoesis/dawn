// Genesis service worker: makes the app installable and lets the shell
// (pages, CSS, JS, built-in environment images) load with no network.
// Live features (AI transcription, environment generation, cloud sync)
// genuinely need network and fail through their own providers offline —
// this worker doesn't and can't fake those.

// Bump on every deploy that touches js/*, css/*, or SHELL_ASSETS — this is
// what forces an already-installed client to drop stale cached files.
const SHELL_CACHE = 'genesis-shell-v602-studio-call';
const RUNTIME_CACHE = 'genesis-runtime-v17';

const SHELL_ASSETS = [
  'assets/icons/genesis-g-180.png', 'assets/icons/genesis-g-192.png', 'assets/icons/genesis-g-512.png', 'assets/icons/genesis-g-maskable-512.png',
  'js/pro-gate.js', 'js/install.js', 'js/ed/shapes.js', 'css/editor-open.css', 'css/editor-room.css', 'js/studio-comfort.js', 'js/wake-local.js', 'js/downloads.js', 'downloads.html', 'js/ai-hub.js', 'css/rejuvini.css', 'js/voice-orb.js', 'assets/brand/rejuvini/rejuvini-mark.js',
  'js/guard.js', 'js/face.js', 'js/appearance.js', 'css/hub.css', 'js/screen-theme.js', 'js/human.js', 'js/keep.js', 'js/song.js',
  'assets/fonts/BricolageGrotesque-Variable.woff2', 'assets/landing/vr-cut.webp',
  'js/home-games.js', 'css/home-games.css', 'css/home-sections.css', 'assets/games/district.svg',
  'js/pro.js', 'js/pro-plans.js',
  'js/project-cover.js', 'css/project-cover.css', 'assets/covers/genesis-studio.jpg', 'assets/home/first-take.webp', 'assets/landing/home-sunset.webp', 'assets/landing/av-shades.webp',
  'js/audio-safe.js', 'js/flow.js', 'css/flow.css', 'js/studio-atelier.js', 'js/studio-drawers.js', 'js/video-rooms.js', 'js/dynamic-rooms.js', 'js/room-media.js', 'css/studio-atelier.css', 'css/studio-stage.css', 'js/studio-stage.js',
  'css/creator-workflow.css', 'css/home-craft.css', 'js/model/creator-project.js', 'js/services/creator-projects.js', 'js/studio-flow.js', 'js/home-projects.js',
  'assets/home/camera.webp', 'assets/home/mic.webp', 'assets/home/prompter.webp', 'assets/home/clapper.webp',
  'js/providers/longpipe-direct.js',
  'assets/fonts/InstrumentSerif-Regular.woff2', 'assets/fonts/InstrumentSerif-Italic.woff2', 'assets/landing/person.webp', 'assets/environments/brick-podcast-room.jpg', 'assets/environments/broadcast-wall.jpg', 'assets/environments/classroom.jpg', 'assets/environments/color-backdrop-studio.jpg',
  'assets/environments/concrete-studio.jpg', 'assets/environments/corporate-office.jpg', 'assets/environments/gear-room.jpg', 'assets/environments/interview-studio.jpg',
  'assets/environments/moody-blue-backdrop.jpg', 'assets/environments/newsroom.jpg', 'assets/environments/outdoor.jpg', 'assets/environments/podcast-studio.jpg',
  'assets/environments/scene-blue-news-depth.png', 'assets/environments/scene-blue-news.jpg', 'assets/environments/scene-classroom-desk-depth.png', 'assets/environments/scene-classroom-desk.jpg',
  'assets/environments/scene-exec-office-depth.png', 'assets/environments/scene-exec-office.jpg', 'assets/environments/scene-library-warm-depth.png', 'assets/environments/scene-library-warm.jpg',
  'assets/environments/scene-living-room-depth.png', 'assets/environments/scene-living-room-fg.png', 'assets/environments/scene-living-room.jpg', 'assets/environments/scene-lounge-seat-depth.png',
  'assets/environments/scene-lounge-seat-fg.png', 'assets/environments/scene-lounge-seat.jpg', 'assets/environments/scene-minimal-studio-depth.png', 'assets/environments/scene-minimal-studio.jpg',
  'assets/environments/scene-news-desk-depth.png', 'assets/environments/scene-news-desk.jpg', 'assets/environments/scene-office-bright-depth.png', 'assets/environments/scene-office-bright.jpg',
  'assets/environments/scene-podcast-wood-depth.png', 'assets/environments/scene-podcast-wood.jpg', 'assets/environments/scene-premium-classroom-depth.png', 'assets/environments/scene-premium-classroom.jpg',
  'assets/environments/scene-premium-library-depth.png', 'assets/environments/scene-premium-library.jpg', 'assets/environments/scene-premium-living-depth.png', 'assets/environments/scene-premium-living.jpg',
  'assets/environments/scene-premium-minimal-depth.png', 'assets/environments/scene-premium-minimal.jpg', 'assets/environments/scene-premium-podcast-depth.png', 'assets/environments/scene-premium-podcast.jpg',
  'assets/environments/scene-premium-sports-depth.png', 'assets/environments/scene-premium-sports.jpg', 'assets/environments/scene-premium-stage-depth.png', 'assets/environments/scene-premium-stage.jpg',
  'assets/environments/scene-premium-talkshow-depth.png', 'assets/environments/scene-premium-talkshow.jpg', 'assets/environments/scene-premium-tech-depth.png', 'assets/environments/scene-premium-tech.jpg',
  'assets/environments/scene-premium-terrace-depth.png', 'assets/environments/scene-premium-terrace.jpg', 'assets/environments/scene-sports-desk-depth.png', 'assets/environments/scene-sports-desk.jpg',
  'assets/environments/scene-stage-hall-depth.png', 'assets/environments/scene-stage-hall.jpg', 'assets/environments/scene-talk-show-depth.png', 'assets/environments/scene-talk-show.jpg',
  'assets/environments/scene-tech-review-depth.png', 'assets/environments/scene-tech-review.jpg', 'assets/environments/scene-terrace-depth.png', 'assets/environments/scene-terrace.jpg',
  'assets/fonts/OFL-SpaceGrotesk.txt', 'assets/fonts/SpaceGrotesk-Variable.woff2', 'assets/icons/icon-192.png', 'assets/icons/icon-512.png',
  'assets/logo-mark.png', 'assets/logo.png', 'assets/scenes/_builtin_order.json', 'assets/scenes/_premium_order.json',
  'assets/scenes/scene-blue-news/LICENCE.txt', 'assets/scenes/scene-blue-news/scene.json', 'assets/scenes/scene-classroom-desk/scene.json', 'assets/scenes/scene-exec-office/LICENCE.txt',
  'assets/scenes/scene-exec-office/scene.json', 'assets/scenes/scene-library-warm/scene.json', 'assets/scenes/scene-living-room/scene.json', 'assets/scenes/scene-lounge-seat/LICENCE.txt',
  'assets/scenes/scene-lounge-seat/scene.json', 'assets/scenes/scene-lounge-seat/source/grok-sofa-original.jpg', 'assets/scenes/scene-minimal-studio/scene.json', 'assets/scenes/scene-news-desk/scene.json',
  'assets/scenes/scene-office-bright/scene.json', 'assets/scenes/scene-podcast-wood/scene.json', 'assets/scenes/scene-premium-classroom/scene.json', 'assets/scenes/scene-premium-library/scene.json',
  'assets/scenes/scene-premium-living/scene.json', 'assets/scenes/scene-premium-minimal/scene.json', 'assets/scenes/scene-premium-podcast/LICENCE.txt', 'assets/scenes/scene-premium-podcast/scene.json',
  'assets/scenes/scene-premium-sports/LICENCE.txt', 'assets/scenes/scene-premium-sports/scene.json', 'assets/scenes/scene-premium-stage/LICENCE.txt', 'assets/scenes/scene-premium-stage/scene.json',
  'assets/scenes/scene-premium-talkshow/scene.json', 'assets/scenes/scene-premium-tech/scene.json', 'assets/scenes/scene-premium-terrace/scene.json', 'assets/scenes/scene-sports-desk/scene.json',
  'assets/scenes/scene-stage-hall/scene.json', 'assets/scenes/scene-talk-show/scene.json', 'assets/scenes/scene-tech-review/scene.json', 'assets/scenes/scene-terrace/scene.json',
  'audio.html', 'auth.html',
  'call.html', 'css/studio-pages-stage.css', 'js/create-pick.js', 'css/pages-stage.css', 'css/library-stage.css', 'css/flow-stage.css', 'js/call-code.js', 'css/screens-stage.css', 'cam.html', 'css/genesis-system.css', 'css/atelier-tokens.css', 'css/ui.css', 'css/landing-atelier.css', 'css/prelaunch.css', 'js/prelaunch.js', 'css/splash.css', 'css/door.css', 'css/room-stage.css', 'js/room-stage.js', 'assets/environments/scene-premium-podcast.jpg', 'assets/landing/midnight.webp', 'js/splash.js', 'js/splash-core.js', 'js/splash-route.js', 'js/genesis-nav.js', 'assets/genesis-loader.svg', 'assets/genesis-q-ivory.svg', 'assets/genesis-q-gold.svg', 'assets/genesis-q.svg',
  'docs/PRIVACY.md', 'docs/TERMS.md',
  'video.html', 'js/video-create.js', 'js/services/video-engine.js', 'js/services/video-online.js', 'css/video-create.css',
  'image.html', 'css/ai-image-studio.css', 'css/create-polish.css', 'css/editor-redesign.css', 'css/editor-workbench.css', 'css/editor-signature.css', 'css/editor-detail-system.css', 'css/editor-atelier.css', 'css/editor-experience.css', 'css/editor-craft.css', 'css/editor-stage.css', 'js/services/image-studio.js', 'js/services/image-consent.js',
  'editor-pro.html', 'js/ed/outro.js', 'js/ed/phone-layout.js', 'css/editor-phone.css', 'editor-classic.html', 'css/editor-pro.css', 'css/editor-layout.css', 'css/components.css', 'css/states.css', 'css/hub-v3.css', 'css/camera-v3.css', 'css/system-v3.css', 'css/legal-v3.css', 'css/targets-v3.css', 'css/library-v3.css', 'css/settings-v3.css', 'js/system-ui.js', 'js/haptics.js', 'js/tooltips.js', 'js/pro.js', 'css/studio-v3.css', 'js/studio-v3.js', 'js/one-ai.js', 'js/ai-voice.js', 'js/ai-powers.js', 'assets/rejuvini-logo.svg', 'assets/rejuvini-mark.svg', 'vendor/html2canvas/html2canvas.min.js', 'css/editor-v3.css', 'css/atelier-workspace.css', 'css/tokens.css', 'css/studio-workspace.css', 'css/tabbar.css', 'js/tabbar.js', 'js/ed/model.js', 'js/ed/timeline-ops.js', 'js/ed/pro-tools.js', 'js/ed/store.js', 'js/model/project-v3.js', 'js/model/scene-recipe.js', 'js/audio/duck.js', 'js/audio/chain.js', 'js/ed/rooms.js', 'js/ed/room.js', 'js/ed/mixlink.js', 'mix.html', 'js/studio-clean-take.js', 'js/providers/scene-library.js', 'js/services/store.js', 'library.html', 'take.html', 'mix.html', 'js/library-page.js', 'js/audio/loudness.js', 'css/atelier-screens.css', 'js/ed/cutout.js', 'js/providers/matte-bake.js', 'js/providers/longpipe-provider.js', 'js/ed/gpu.js', 'js/ed/versions.js', 'js/ed/captions.js', 'js/ed/transcript.js', 'js/ed/caption-ops.js', 'js/ed/whisper-worker.js', 'js/ed/sfx.js', 'js/ed/extras.js', 'js/ed/maskgeom.js', 'js/ed/masktools.js', 'js/ed/export.js', 'js/ed/proxy.js', 'js/ed/anim.js', 'vendor/mp4-muxer/mp4-muxer.js', 'js/ed/fonts-data.js', 'js/ed/text.js', 'js/ed/s117-transition.js', 'js/ed/s118-graphics.js', 'js/ed/s119-export-opts.js', 'js/ed/s120-access.js', 'js/ed/engine.js', 'js/ed/previews.js', 'js/lut.js', 'assets/manifest.json', 'js/ed/ui.js', 'js/ed/s27.js', 'js/ed/s26.js', 'js/ed/s31-draw-mask.js', 'js/ed/edit-tools.js', 'js/ed/edit-ui.js', 'js/ed/s29.js', 'js/ed/s32-keyframes.js', 'js/ed/s33-audio.js', 'js/ed/s34-colour.js', 'js/ed/s36-trans.js', 'js/ed/s38-smart.js', 'js/ed/s60-brands-logic.js', 'js/ed/s60-chart-logic.js', 'js/ed/s60-chart.js', 'js/ed/s39-brand.js', 'js/ed/s40-export.js', 'js/ed/s41-settings.js', 'js/ed/s42-quality.js', 'js/ed/s42-macros.js', 'js/ed/s42-variants.js', 'js/ed/s42-interchange.js', 'js/ed/s42-ui.js', 'js/audio/truepeak.js', 'vendor/lamejs/lamejs.iife.js', 'js/ed/s37-lottie.js', 'vendor/lottie/lottie_light_canvas.min.js', 'js/ed/s24-canvas.js', 'js/ed/s23-batch.js', 'js/ed/s25-layouts.js', 'js/ed/s30-batch4.js', 'js/ed/s22-bin.js', 'js/ed/s21-home.js', 'js/ed/panels.js', 'js/ed/bundle.js', 'js/ed/s65-share.js', 'js/ed/polish.js', 'js/ed/s121-logic.js', 'js/ed/s130-gpu-cutout-logic.js', 'js/ed/s130-gpu-cutout.js', 'js/ed/s121-ui.js', 'js/ed/gllib.js', 'js/ed/filters-lib.js', 'js/ed/glfx.js', 'js/ed/library-ui.js', 'js/ed/sfx-lib.js', 'js/ed/sfx-ui.js', 'js/ed/tpl-lib.js', 'js/ed/tpl-ui.js', 'js/ed/autoedit.js', 'js/ed/anim-stickers.js', 'js/ed/s43-stickers.js', 'js/ed/s44-speed.js', 'js/ed/s45-motion.js', 'js/ed/s47-music-logic.js', 'js/ed/s47-music.js', 'js/ed/s44-media-search.js', 'js/ed/s46-logic.js', 'js/ed/s46-captions.js', 'js/ed/s47-tts-logic.js', 'js/ed/s57-lang-logic.js', 'js/ed/tts-lang-worker.js', 'js/ed/s47-tts.js', 'js/ed/s48-track-logic.js', 'js/ed/s48-track.js', 'js/ed/s53-track-logic.js', 'js/ed/s53-tracking.js', 'js/ed/s65-logic.js', 'js/ed/s64-upscale.js', 'js/ed/s66-hair.js', 'js/ed/s67-voiceclone.js', 'js/ed/s68-dub.js', 'js/ed/s70-logic.js', 'js/ed/s70-frontier.js', 'js/ed/s71-logic.js', 'js/ed/s71-talk.js', 'js/ed/s72-aivideo.js', 'js/ed/s73-song.js', 'js/ed/s74-sound.js', 'js/ed/s75-director-logic.js', 'js/ed/s75-director.js', 'js/ed/s80-erase.js', 'js/ed/s80-erase-worker.js', 'css/editor-director.css', 'css/editor-music.css', 'vendor/lipsync-2d/runtime.js', 'vendor/lipsync-2d/constants.js', 'vendor/lipsync-2d/decoder.js', 'vendor/lipsync-2d/mel.js', 'js/ed/en-g2p.js', 'js/ed/s54-create-logic.js', 'js/ed/s54-create.js', 'css/s54-create.css', 'js/ed/s55-agent-logic.js', 'js/ed/s55-agent.js', 'js/ed/ai-director.js', 'js/ed/ai-translate.js', 'js/ed/ux-polish.js', 'js/ed/editor-workbench.js', 'js/ed/editor-experience.js', 'js/ed/s58-aiimage-logic.js', 'js/ed/s58-aiimage.js', 'css/s58-aiimage.css', 'js/ed/s56-tpl-logic.js', 'js/ed/s56-tpl.js', 'js/ed/s60-sync-logic.js', 'js/providers/project-sync-provider.js', 'js/ed/s60-sync.js', 'js/providers/media-sync-provider.js', 'js/ed/s60-media.js', 'js/ed/s60-sync-ui.js', 'js/ed/s60-autosync.js', 'js/take-cache.js', 'js/ed/s61-logic.js', 'js/ed/s61-create.js', 'js/ed/s62-logic.js', 'js/ed/s62-repair.js', 'js/ed/s63-punch.js', 'js/ed/s63-scenes.js', 'js/ed/s63-bar.js', 'js/ed/velocity.js', 'js/ed/pro-tags.js', 'js/ed/beats.js', 'js/ed/library-pack.js', 'js/ed/screenrec.js', 'vendor/pdfjs/pdf.min.mjs', 'vendor/pdfjs/pdf.worker.min.mjs', 'css/s55-agent.css', 'css/editor-ux.css', 'assets/genesis-logo-atelier.png', 'js/services/genesis-ai.js', 'js/ed/s52-enhance.js', 'js/ed/s52-logic.js', 'js/ed/s51-body.js', 'js/ed/s49-zip.js', 'js/ed/s49-audio-ai-logic.js', 'js/ed/s49-audio-ai.js', 'js/ed/s50-colour-pro-logic.js', 'js/ed/s50-colour-pro.js', 'js/ed/tts-worker.js', 'assets/library/motion/index.json', 'js/ed/face-fx.js', 'js/ed/device-intelligence.js', 'js/ed/device-transfer.js', 'assets/library/animated/index.json', 'environments.html', 'home.html', 'index.html', 'js/ed/retouch-logic.js', 'js/ed/retouch.js', 'js/ed/m36-core.js', 'js/ed/m36-masks.js', 'js/ed/s35-perspective.js', 'js/ed/text39-logic.js', 'js/ed/text39.js',
  'blindtest.html', 'css/pass-v3.css', 'js/studio-extra.js', 'js/call-captions.js',
  'js/app.js', 'js/audio-chain.js', 'js/audio-mix.js', 'js/audio-studio.js',
  'js/audio-ui.js', 'js/auth.js', 'js/ba-capture.js', 'js/benchmark.js',
  'js/blindtest.js', 'js/brand-core.js', 'js/call.js', 'js/meet-core.js', 'live.html', 'js/live/layout.js', 'js/live/protocol.js', 'js/live/permissions.js', 'js/live/store.js', 'js/live/room.js', 'js/live/present.js', 'js/live/record.js', 'css/live.css', 'js/return-to.js', 'js/broadcast.js', 'js/brand-kit.js', 'js/audio/loudness.js', 'css/broadcast.css', 'js/cam.js',
  'js/camera-bridge-client.js', 'js/camera-control.js', 'js/config.example.js', 'js/config.js',
  'js/design-system.js', 'js/desklabel.js', 'js/dev-gate.js', 'js/diagnostics.js', 'js/flags.js', 'js/hooks.js', 'css/hooks-v3.css', 'css/flat-v3.css', 'js/instant-start.js',
  'js/my-camera.js', 'js/after-edit.js', 'js/editor.js', 'js/effects-speed.js', 'js/enhance-core.js', 'js/enhance.js',
  'js/error-boundary.js', 'js/face-fit-core.js', 'js/first-run.js', 'js/genesis-design.js',
  'js/gesture-control.js', 'js/golive-core.js', 'js/golive.js', 'js/grade-core.js',
  'js/grade-ui.js', 'js/graphics.js', 'js/studio-onscreen.js', 'js/hand-gesture-core.js', 'js/icons.js',
  'js/iris.js', 'js/landing.js', 'js/legal.js', 'js/light-meter.js',
  'js/loader.js', 'js/looks.js', 'js/multisource-core.js', 'js/multisource.js',
  'js/nav.js', 'js/net-status.js', 'js/ort-loader.js', 'js/projects-page.js',
  'js/prompter-core.js', 'js/prompter-remote.js', 'js/providers/auth-provider.js', 'js/providers/captions-provider.js',
  'js/providers/composition-engine.js', 'js/providers/environment-provider.js', 'js/providers/face-provider.js', 'js/providers/gl-matte.js',
  'js/providers/groq-transcription.js', 'js/providers/hands-provider.js', 'js/providers/lufs-meter.js', 'js/providers/mask-clean.js',
  'js/providers/mask-motion.js', 'js/providers/mask-refine.js', 'js/providers/matte-refine.js', 'js/providers/video-guard.js', 'js/providers/engine-policy.js', 'js/providers/temporal-matte.js', 'js/providers/band-refine-core.js', 'js/providers/matte-critic.js', 'js/providers/roi-track.js', 'js/providers/perf-profile.js', 'js/providers/quality-governor.js',
  'js/providers/pose-gate.js', 'js/providers/realism-engine.js', 'js/providers/render-provider.js',   'js/providers/scene-engine.js', 'js/providers/scene-library.js',
  'js/providers/scene-meta.js', 'js/providers/storage-provider.js', 'js/providers/stream-provider.js',
  'js/qr.js', 'js/rec-extras.js', 'js/remote.js', 'js/render-core.js',
  'js/render-ui.js', 'js/render-worker.js', 'js/scene-wizard.js', 'js/seg-presets.js', 'js/seg-diagnostics.js', 'js/stage-calm.js',
  'js/show-core.js', 'js/show.js', 'js/storage.js', 'js/studio-check.js',
  'js/studio-shell.js', 'js/studio-ux.js', 'js/supabase-loader.js', 'js/teleprompter.js',
  'js/templates.js', 'js/trim.js', 'js/worklets/lufs-worklet.js', 'js/worklets/rnnoise-worklet.js',
  'landing.html', 'manifest.json', 'privacy.html', 'projects.html',
  'remote.html', 'reset-password.html', 'settings.html', 'appearance.html', 'studio.html', 'subscription.html', 'profile.html', 'me.html', 'js/me.js',
  'terms.html', 'vendor/webm-muxer/webm-muxer.js', 'vendor/supabase/supabase.js',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(SHELL_CACHE)
      .then((cache) => cache.addAll([...new Set(SHELL_ASSETS)].map((u) => new Request(u, { cache: 'reload' })))) // fresh from the server, so one release lands together // addAll rejects the whole list on one repeat
      .then(() => self.skipWaiting())
      .catch((err) => { console.error('Genesis SW: shell precache failed; install aborted', err); throw err; })
  );
});

// Downloads stay on the device. Updates only ever delete this app's own old shell and runtime caches, never anything else
// (model packs live in 'genesis-models-v1' and in the speech library's 'transformers-cache').
const MODEL_CACHE = 'genesis-models-v1';
const PINNED = (url) => /(^|\.)(huggingface\.co|hf\.co|longpipe\.dev)$|^storage\.googleapis\.com$/.test(url.hostname) || /@\d+\.\d+\.\d+/.test(url.pathname);

async function rescue(name) {   // an old runtime cache may hold engine files: move them somewhere permanent first
  const from = await caches.open(name), to = await caches.open(MODEL_CACHE);
  for (const req of await from.keys()) {
    const url = new URL(req.url);
    if (url.origin !== self.location.origin && PINNED(url)) await to.put(req, await from.match(req));
  }
}

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((names) => Promise.all(
        names.filter((n) => /^genesis-(shell|runtime)-/.test(n) && n !== SHELL_CACHE && n !== RUNTIME_CACHE)
          .map((n) => (n.startsWith('genesis-runtime-') ? rescue(n) : Promise.resolve()).then(() => caches.delete(n)))
      ))
      .then(() => self.clients.claim())
  );
});

// v0.84: cross-origin isolation WITHOUT server headers. GitHub Pages cannot send the _headers file, and without COOP/COEP the browser
// has no SharedArrayBuffer, so the matting WASM runs on ONE thread (3 s per frame on a phone). The service worker adds the same two
// headers (same values as _headers) to every same-origin response, including worker scripts and wasm. Cross-origin responses are untouched.
const ISO_HEADERS = { 'Cross-Origin-Opener-Policy': 'same-origin', 'Cross-Origin-Embedder-Policy': 'credentialless' };
function iso(res) {
  try {
    if (!res || res.type === 'opaque' || res.type === 'opaqueredirect' || res.type === 'error' || res.status === 0) return res;
    const h = new Headers(res.headers);
    for (const k in ISO_HEADERS) h.set(k, ISO_HEADERS[k]);
    return new Response(res.body, { status: res.status, statusText: res.statusText, headers: h });
  } catch (e) { return res; }
}

// "Your download is ready" (js/downloads.js): bring the app forward, or open it where the download was wanted.
self.addEventListener('notificationclick', (event) => {
  const url = (event.notification.data && event.notification.data.url) || 'home.html';
  event.notification.close();
  event.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((open) => (open[0] ? open[0].focus() : self.clients.openWindow(url))));
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  // Partial downloads (large model files) go straight to the network: the cache cannot hold a 206 and would answer it with the wrong bytes.
  if (req.headers.has('range')) return;

  const url = new URL(req.url);

  if (url.origin === self.location.origin && !(url.pathname.includes('/music/') && url.pathname.endsWith('.json')) && /\/(vendor|models\/longpipe|assets\/textfonts|assets\/library\/(sfx|music|stickers|stickers3d|motion|animated))\//.test(url.pathname)) {
    // Self-hosted engine files (MediaPipe wasm + model, ~11 MB): CACHE-FIRST. They are versioned by path and never
    // change in place, so after the first visit Studio starts without downloading anything.
    event.respondWith(
      caches.match(req).then((cached) => (cached ? iso(cached) : fetch(req).then((res) => {
        // v0.89: clone BEFORE iso() takes the body. Cloning later (inside the .then) threw "body already used", so nothing was ever cached since v0.84.
        if (res && res.ok) { const copy = res.clone(); caches.open(RUNTIME_CACHE).then((c) => c.put(req, copy)).catch(() => {}); }
        return iso(res);
      })))
    );
    return;
  }

  if (url.origin === self.location.origin) {
    // Network-first, code must all come from the same release (a mix of old and new files breaks screens), so it
    // waits for the network; only pictures, fonts and sounds fall back to the cache quickly
    // and the network carries on refreshing it for next time.
    const wrap = (res) => (/\/auth\.html$/.test(url.pathname) ? res : iso(res));   // the sign-in page hosts the Cloudflare check: no isolation there
    event.respondWith((async () => {
      const net = fetch(req, { cache: 'no-cache' }).then((res) => {
        if (res && res.ok) { const copy = res.clone(); caches.open(SHELL_CACHE).then((c) => c.put(req, copy)).catch(() => {}); }
        return res;
      });
      event.waitUntil(net.catch(() => {}));
      const cached = await caches.match(req, { ignoreSearch: req.mode === 'navigate' }); // ?next= and ?rec= pages must open offline too
      if (cached) {
        // the loader script itself is served at once: it has to be on screen before anything slow
        if (/\/js\/(genesis-nav|splash|splash-core|splash-route)\.js$/.test(url.pathname)) {   // wait only briefly: these must be on screen first
          const quick = await Promise.race([net.catch(() => null), new Promise((done) => setTimeout(done, 700, null))]);
          return wrap(quick || cached);
        }
        const fresh = await Promise.race([net.catch(() => null), new Promise((done) => setTimeout(done, /\.(js|mjs|css|html|json)$/.test(url.pathname) || req.mode === 'navigate' ? 20000 : 700, null))]);
        return wrap(fresh || cached);
      }
      try { return wrap(await net); } catch (err) {
        if (req.mode !== 'navigate') throw err;
        return new Response('<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><title>Genesis</title><body style="margin:0;background:#000;color:#f3efe7;font:16px system-ui;display:grid;place-content:center;justify-items:center;gap:18px;height:100vh"><img src="assets/genesis-loader.svg" width="76" alt=""><p>No connection yet.</p><button onclick="location.reload()" style="font:inherit;padding:12px 22px;border:0;border-radius:10px;background:#d2a565;color:#000">Try again</button>', { headers: { 'content-type': 'text/html; charset=utf-8' } });
      }
    })());
    return;
  }

  // Cross-origin: cache the static SDK module and versioned Longpipe model weights
  // so the shell can boot offline after a first load. Live API hosts
  // (Groq, Genesis image gateway, Supabase) are left untouched — a cached
  // "successful" response there would mean serving stale data offline.
  if (!/jsdelivr\.net|unpkg\.com|cdn\.longpipe\.dev|huggingface\.co|(^|\.)hf\.co$|storage\.googleapis\.com/.test(url.hostname)) return;

  event.respondWith(
    caches.match(req).then((cached) => cached || fetch(req).then((res) => {
      if (res && res.ok) { const copy = res.clone(); caches.open(PINNED(url) ? MODEL_CACHE : RUNTIME_CACHE).then((c) => c.put(req, copy)).catch(() => {}); }
      return res;
    }))
  );
});
