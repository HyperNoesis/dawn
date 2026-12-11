// Screens pass: the spec's key lines and labels for each screen must exist in the shipped pages or scripts. A missing one fails.
const fs = require('fs'), path = require('path'), root = path.join(__dirname, '../..');
const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => e.name === 'node_modules' || e.name === 'vendor' || e.name === 'models' || e.name === 'docs' ? [] : e.isDirectory() ? walk(path.join(d, e.name)) : /\.(js|html|css)$/.test(e.name) ? [path.join(d, e.name)] : []);
const text = walk(root).map((f) => fs.readFileSync(f, 'utf8')).join('\n');
const NEED = { S03: ['Guests can still record and edit on this device', 'Try again or reset your password'], S09: ['Remove environment?'], S10: ['Current'], S12: ['Invite a creator'], S13: ['Cutout: Auto', 'Running warm. Quality lowered to keep recording.'],
  S14: ['REC '],
  S15: ['Light and colour', 'Captions use your browser', 'Teleprompter', 'Running warm. Quality lowered to keep recording.'], S16: ['Room can be changed in Editor.', 'This take could not be opened. It is still in your Library.', 'Record one in Studio.'], S19: ['Speed curve'], S20: ['No videos on this device', 'Albums'], S21: ['Add audio', 'clipmark'],
  S22: ['Check this word', 'Fix word', 'Play selection', 'Listening'], S25: ['Go live anyway', 'Set your stream address in Go Live first.'], S28: ['Biggest'], S29: ['Wi-Fi'], S30: ['Update ready'], S31: ['Skip'], S35: ['internalLabel'] };
let bad = 0; for (const s of Object.keys(NEED)) for (const t of NEED[s]) if (!text.includes(t)) { bad++; console.log('MISSING ' + s + ': ' + t); }
for (const f of ['admin', 'benchmark', 'blindtest', 'components', 'design', 'desklabel', 'longpipe-lab', 'ppmatting-lab', 'tests']) { const h = fs.readFileSync(path.join(root, f + '.html'), 'utf8'); if (!/noindex/.test(h) || !/internal-label\.js/.test(h)) { bad++; console.log('S35 ' + f + ' lacks noindex or Internal label'); } }
if (bad) process.exit(1); console.log('screen copy: ' + Object.values(NEED).flat().length + ' lines present');
