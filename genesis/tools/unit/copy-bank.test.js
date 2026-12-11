// K-08: the copy bank lines (section 11) must exist verbatim in the product source. A line that is reworded fails here.
const fs = require('fs'), path = require('path'), root = path.join(__dirname, '../..');
const src = ['js/system-ui.js', 'js/net-status.js', 'js/cam.js', 'js/app.js', 'js/ed/panels.js', 'js/broadcast.js', 'js/call.js', 'auth.html', 'library.html', 'take.html'].map((f) => fs.readFileSync(path.join(root, f), 'utf8')).join('\n');
const LINES = [
  ["Camera is blocked. Allow it in your browser's site settings, then tap Start camera.", 'camera denied'],
  ["Microphone is blocked. Allow it in your browser's site settings. Recording without sound is possible.", 'mic denied'],
  ['Storage is full. Your recording so far is saved. Clean up to continue.', 'storage full'],
  ['Running warm. Quality lowered to keep recording.', 'heat'],
  ['Your project is safe.', 'export failed'],
  ['Offline. Editing keeps working; sharing needs a connection.', 'offline'],
  ['Reconnecting… (try ', 'call dropped'],
  ['Replace with free or upgrade.', 'Pro at export'],
  ['Recovered your last recording. Open it.', 'recovered draft'],
  ['Nothing here yet', 'empty library'],
  ['Not available: start the camera first.', 'disabled tap'],
  ['Try again or reset your password.', 'sign-in error'],
  ['Set your stream address in Go Live first.', 'stream address'],
  ['Guests can still record and edit on this device.', 'offline sign-in'],
  ['Saved to your Library', 'your take saved line'], ['Room can be changed in Editor.', 'your take room line'], ['This take could not be opened. It is still in your Library.', 'your take error']
];
let bad = 0; for (const [t, n] of LINES) if (!src.includes(t)) { bad++; console.log('MISSING copy-bank line (' + n + '): ' + t); }
if (bad) process.exit(1); console.log('copy bank: ' + LINES.length + ' lines found verbatim');
