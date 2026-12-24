/**
 * EnvironmentProvider — interface contract.
 *
 *   list(): Array<{ id, name, type }>
 *   render(ctx, id, width, height): void   // draws the environment into a canvas context
 *   addCustomImage(id, name, imageElement): void
 */

const BUILT_IN_ENVIRONMENTS = [
  { id: 'moody-blue-backdrop', name: 'Ocean Lounge', category: 'Studio', colors: ['#0c4a6e', '#050a0f'], image: 'assets/environments/moody-blue-backdrop.jpg' },
  { id: 'brick-podcast-room', name: 'Spaceship Deck', category: 'Podcast', colors: ['#0a1a3a', '#1c120d'], image: 'assets/environments/brick-podcast-room.jpg' },
  { id: 'podcast-studio', name: 'Walnut Studio', category: 'Podcast', colors: ['#4a2c1c', '#0d0715'], image: 'assets/environments/podcast-studio.jpg' },
  { id: 'corporate-office', name: 'City Penthouse', category: 'Work', colors: ['#1c2a48', '#aab8c2'], image: 'assets/environments/corporate-office.jpg' },
  { id: 'newsroom', name: 'World News', category: 'Broadcast', colors: ['#0d2f66', '#090a0f'], image: 'assets/environments/newsroom.jpg' },
  { id: 'classroom', name: 'Grand Library', category: 'Work', colors: ['#3a2618', '#ebedee'], image: 'assets/environments/classroom.jpg' },
  { id: 'outdoor', name: 'Island Beach', category: 'Lifestyle', colors: ['#4fb8c0', '#e0f7fa'], image: 'assets/environments/outdoor.jpg' },
  { id: 'interview-studio', name: 'Summit Lounge', category: 'Broadcast', colors: ['#8a5a48', '#150a0a'], image: 'assets/environments/interview-studio.jpg' },
  { id: 'concrete-studio', name: 'Star Cockpit', category: 'Studio', colors: ['#2a2018', '#22262b'], image: 'assets/environments/concrete-studio.jpg' },
  { id: 'broadcast-wall', name: 'Ancient Forest', category: 'Broadcast', colors: ['#2c3c1c', '#060912'], image: 'assets/environments/broadcast-wall.jpg' },
  { id: 'color-backdrop-studio', name: 'Desert Night', category: 'Studio', colors: ['#12284a', '#e7e7ea'], image: 'assets/environments/color-backdrop-studio.jpg' },
  { id: 'gear-room', name: 'Beach House', category: 'Studio', colors: ['#8a6038', '#0c0c0e'], image: 'assets/environments/gear-room.jpg' },
  { id: 'starliner-deck', name: 'Starliner Deck', category: 'Studio', colors: ['#10163a', '#d6ad70'], image: 'assets/environments/starliner-deck.jpg' },
];


// Rooms saved or linked under a retired desk-scene id open the matching current room.
const RETIRED_ROOMS = { 'scene-premium-podcast': 'podcast-studio', 'scene-premium-talkshow': 'interview-studio', 'scene-premium-terrace': 'gear-room', 'scene-premium-minimal': 'podcast-studio', 'scene-premium-living': 'interview-studio', 'scene-premium-library': 'classroom', 'scene-premium-classroom': 'classroom', 'scene-premium-tech': 'concrete-studio', 'scene-premium-stage': 'concrete-studio', 'scene-premium-sports': 'brick-podcast-room' };
const roomId = (id) => RETIRED_ROOMS[id] || (/^scene-/.test(id || '') ? 'moody-blue-backdrop' : id);

const CUSTOM_ENV_KEY = 'vs_custom_environments';

class StaticEnvironmentProvider {
  constructor() {
    this.customImages = new Map(); // id -> HTMLImageElement
    this.customNames = new Map();  // id -> display name
    this.builtinImageCache = new Map(); // id -> HTMLImageElement (real photos for built-ins that have one)
  }

  /** Preloads real photos for any built-in environment that has one, so render() can draw them synchronously. */
  async loadBuiltinImages() {
    const withImages = BUILT_IN_ENVIRONMENTS.filter(e => e.image && !this.builtinImageCache.has(e.id));
    await Promise.all(withImages.map(env => new Promise((resolve) => {
      const img = new Image();
      img.onload = () => { this.builtinImageCache.set(env.id, img); resolve(); };
      img.onerror = () => resolve(); // falls back to gradient if the photo fails to load
      img.src = env.image;
    })));
  }

  list() {
    const builtIns = BUILT_IN_ENVIRONMENTS.map(e => ({ id: e.id, name: e.name, type: e.image ? 'photo' : 'gradient', category: e.category || 'Custom' }));
    const custom = Array.from(this.customImages.keys()).map(id => ({ id, name: this.customNames.get(id) || id, type: 'image', category: 'Custom' }));
    return [...builtIns, ...custom];
  }

  addCustomImage(id, imageElement, name) {
    this.customImages.set(id, imageElement);
    this.customNames.set(id, name || id);
  }

  removeCustomImage(id) {
    this.customImages.delete(id);
    this.customNames.delete(id);
    const stored = JSON.parse(localStorage.getItem(CUSTOM_ENV_KEY) || '[]').filter(e => e.id !== id);
    localStorage.setItem(CUSTOM_ENV_KEY, JSON.stringify(stored));
  }

  renameCustomImage(id, newName) {
    if (!this.customImages.has(id)) return;
    this.customNames.set(id, newName);
    const stored = JSON.parse(localStorage.getItem(CUSTOM_ENV_KEY) || '[]');
    const entry = stored.find(e => e.id === id);
    if (entry) { entry.name = newName; localStorage.setItem(CUSTOM_ENV_KEY, JSON.stringify(stored)); }
  }

  /**
   * Persists a custom background to localStorage (downscaled to keep the
   * browser's storage quota sane) so it survives reloads and shows up on
   * every page, not just the one it was uploaded from.
   */
  static async persistCustomImage(name, imageElement) {
    const sourceWidth = Number(imageElement && imageElement.naturalWidth);
    const sourceHeight = Number(imageElement && imageElement.naturalHeight);
    if (!Number.isFinite(sourceWidth) || !Number.isFinite(sourceHeight) ||
        sourceWidth < 1 || sourceHeight < 1 || sourceWidth > 8192 || sourceHeight > 8192 ||
        sourceWidth * sourceHeight > 24000000) {
      throw new Error('Image dimensions exceed the safe limit (8192 px per edge, 24 megapixels total).');
    }
    const maxWidth = 1280;
    const scale = Math.min(1, maxWidth / sourceWidth);
    const w = Math.max(1, Math.round(sourceWidth * scale));
    const h = Math.max(1, Math.round(sourceHeight * scale));
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const context = c.getContext('2d');
    if (!context) throw new Error('This browser could not allocate an environment image surface.');
    context.drawImage(imageElement, 0, 0, w, h);
    const dataUrl = c.toDataURL('image/jpeg', 0.85);

    const id = 'custom-' + Date.now();
    const stored = JSON.parse(localStorage.getItem(CUSTOM_ENV_KEY) || '[]');
    stored.push({ id, name, dataUrl });
    try {
      localStorage.setItem(CUSTOM_ENV_KEY, JSON.stringify(stored));
    } catch (e) {
      throw new Error('Could not save — local storage is full. Try deleting an old custom environment first.');
    }
    return id;
  }

  /** Returns a CSS background value for card thumbnails — the real gradient/image, not a placeholder icon alone. */
  getPreviewStyle(id) {
    if (this.customImages.has(id)) {
      return `background-image:url(${this.customImages.get(id).src}); background-size:cover; background-position:center;`;
    }
    const env = BUILT_IN_ENVIRONMENTS.find(e => e.id === roomId(id));
    if (!env) return '';
    if (env.image) {
      return `background-image:url(${env.image}); background-size:cover; background-position:center;`;
    }
    return `background: linear-gradient(160deg, ${env.colors[0]}, ${env.colors[1]});`;
  }

  /** Loads previously persisted custom environments into this provider instance. */
  async hydrateFromStorage() {
    const stored = JSON.parse(localStorage.getItem(CUSTOM_ENV_KEY) || '[]');
    await Promise.all([
      this.loadBuiltinImages(),
      ...stored.map(entry => new Promise((resolve) => {
        const img = new Image();
        img.onload = () => { this.addCustomImage(entry.id, img, entry.name); resolve(); };
        img.onerror = () => resolve();
        img.src = entry.dataUrl;
      }))
    ]);
  }

  render(ctx, id, width, height) {
    if (this.customImages.has(id)) {
      ctx.drawImage(this.customImages.get(id), 0, 0, width, height);
      return;
    }
    if (this.builtinImageCache.has(roomId(id))) {
      ctx.drawImage(this.builtinImageCache.get(roomId(id)), 0, 0, width, height);
      return;
    }
    const env = BUILT_IN_ENVIRONMENTS.find(e => e.id === roomId(id)) || BUILT_IN_ENVIRONMENTS[0];
    const grad = ctx.createLinearGradient(0, 0, 0, height);
    grad.addColorStop(0, env.colors[0]);
    grad.addColorStop(1, env.colors[1]);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
  }
}

/**
 * AIEnvironmentProvider — shared Genesis image service for virtual backgrounds.
 * Provider credentials remain on the image server; no secret is shipped to the browser.
 */
class AIEnvironmentProvider {
  async generate(promptText, options) {
    const V = window.VS || {}, A = window.GenesisAI, o = options || {};
    if (!A || !A.image) throw new Error('Rejuvini AI image generation is not available.');
    const health = await A.imageCheck({ fresh: true });
    if (!health || !health.ready) throw new Error('Rejuvini AI image generation is not ready on the server.');
    if (!V.confirmImageConsent || !(await V.confirmImageConsent('Genesis sends your room description and any selected reference pictures to its image service, which runs FLUX.2 Klein through Cloudflare Workers AI. Your camera stream and video project are not uploaded.'))) return null;
    const sizes = { '16:9': [1280, 720], '9:16': [720, 1280], '1:1': [1024, 1024] };
    const dims = sizes[o.ratio || '16:9'] || sizes['16:9'];
    return A.image({ prompt: String(promptText || '').slice(0, 1000), width: o.width || dims[0], height: o.height || dims[1], refs: o.refs || [], signal: o.signal, timeoutMs: o.timeoutMs || 150000 });
  }
}

window.VS = window.VS || {};
window.VS.StaticEnvironmentProvider = StaticEnvironmentProvider;
window.VS.BUILT_IN_ENVIRONMENTS = BUILT_IN_ENVIRONMENTS;
window.VS.AIEnvironmentProvider = AIEnvironmentProvider;
