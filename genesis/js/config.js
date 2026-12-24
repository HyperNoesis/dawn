/**
 * App configuration.
 *
 * Leave both fields empty to keep using local-device-only accounts
 * (js/providers/auth-provider.js -> LocalAuthProvider) — nothing to set up,
 * works offline, no cost.
 *
 * Fill both in once you've created a Supabase project (see docs/DEPLOY.md)
 * to switch to real, cross-device accounts backed by Postgres + Supabase
 * Auth. No other file needs to change — this is the one switch.
 */
// Landing page ambient song: opt-in only. The landing page skips its auto-start
// whenever this flag is set, so the song never begins on a visitor's first
// tap/click/key. The header sound button clears the flag and plays as before.
try { sessionStorage.setItem('genesis-song-off', '1'); } catch (e) {}

window.VS = window.VS || {};
window.VS.config = {
  // M5 business details. The Privacy and Terms pages fill these in; while any is empty they show a visible "not ready to publish" banner.
  // Set studioOpen to true the day the studio is ready: until then every "Open Studio" button on the landing page shows "Coming soon".
  studioOpen: true,
  business: { name: '', email: '', jurisdiction: 'Nigeria', effectiveDate: '', whatsapp: '' },
  // Optional hosted payment links (e.g. a Paystack payment page). Empty = the pricing buttons say "Join the pilot" instead.
  payLinks: { pro: '' },
  // Set to true once the Flutterwave edge function is deployed (docs/PAYMENTS.md). Until then Plans shows prices and says payments open soon.
  paymentsOpen: false,
  // The paywall switch. true = Pro and Studio features need an active pass. Turn on only after payments work.
  paywall: false,
  // Call relay (TURN). Without it, live calls fail on many mobile networks. Paste the values from your TURN provider.
  // These reach every visitor's browser: use a provider's limited or expiring credentials, never an account secret.
  turn: { urls: '', username: '', credential: '' },
  // Bank transfer details shown on Plans (subscription.html). accountName is what the customer sees in their bank app: make it match the account exactly.
  bank: { bankName: 'Moniepoint', accountName: 'Jrock12', accountNumber: '8262363207' },
  // Free key from klipy.com/developers switches on GIF search in the video editor for everyone.
  gifKey: 'eq5yozkrW036NtuX4oZmBLPYcpc2YUjNSPeX3WfUWfQSwHgXg2wYM3Uosf6r6J5D',
  // Cloudflare Turnstile SITE key (public). The secret key lives only in Supabase > Authentication > Attack Protection, never here.
  turnstileSiteKey: '0x4AAAAAAG-y34B9eixba3Zv',
  videoEndpoint: '', /* address of the Modal video server (server/video/app.py). Empty = run on the device. */
  supabaseUrl: 'https://fjeutowxlscqgjcobqmd.supabase.co',
  supabaseAnonKey: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImZqZXV0b3d4bHNjcWdqY29icW1kIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTU4MDU3NTgsImV4cCI6MjExMTM4MTc1OH0.DMHSmhIhoVpkZcDio43ZTsrjbsRAX4fjWZeEsNJPIGE',  // public anon key (safe in the browser; protected by row-level security)

  // Live calling (call.html) needs a signaling server — see server/README.md
  // to deploy one (free options included). Leave empty and Live calling
  // stays visibly disabled rather than pretending to connect to nothing.
  signalingUrl: 'wss://genesis-signaling.onrender.com',
  aiGatewayUrl: 'https://fjeutowxlscqgjcobqmd.supabase.co/functions/v1/genesis-ai-v2',
  imageGatewayUrl: 'https://genesis-signaling.onrender.com',
  // Dedicated Genesis image service; populated after its Render web service is live.
  imageGatewayUrl: 'https://genesis-signaling.onrender.com',

  // OPTIONAL experimental AI re-render of a RECORDED clip (server/render-relay.js, docs/LEVEL3_EXPERIMENT.md).
  // Empty = the button is hidden and nothing is ever uploaded. If set, the clip leaves the device only after the user confirms.
  renderRelayUrl: '',
  // Optional button text for the relay button (e.g. 'Studio Export: clean cutout on scene' when renderRelayUrl points at the gpu/ Studio Export service).
  renderRelayLabel: '',

  // Shared provider secrets must never be added to this public static file.
  // Groq accepts only a personal per-device key in localStorage.
};
