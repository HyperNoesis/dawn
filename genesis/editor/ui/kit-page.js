import * as k from './components/kit.js';
import { ICONS, icon } from './components/icons.js';
const add = (title, nodes, cls = 'row') => {
  const h = document.createElement('h2'), d = document.createElement('div');
  h.textContent = title; d.className = cls; d.append(...nodes); document.getElementById('kit').append(h, d);
};
add('Buttons', [k.button('Export', { kind: 'primary' }), k.button('Split'), k.button('Snap', { pressed: true }), k.button('Disabled', { disabled: true }), k.button('Export', { kind: 'primary', disabled: true })]);
add('Tool row', [k.tool('split', 'Split'), k.tool('speed', 'Speed', { active: true }), k.tool('volume', 'Volume'), k.tool('crop', 'Crop', { disabled: true })], 'scroll');
add('Keyframe', [k.keyframeButton(), k.keyframeButton(true)]);
add('Scrub slider', [k.slider('Brightness', { min: -100, max: 100, value: 0 }), k.slider('Disabled', { value: 40, disabled: true })]);
add('Number field', [k.numberField('Scale', 100)]);
add('Asset tiles', [k.assetTile('Default'), k.assetTile('Selected', { selected: true }), k.assetTile('Loading', { loading: true }), k.assetTile('Paid', { pro: true })]);
add('Clips', ['video', 'image', 'audio', 'text', 'effect', 'sticker', 'adjustment'].map(t => k.clip(t, t)).concat(k.clip('video', 'selected', { selected: true })));
add('Transition', [k.transitionChip(), k.transitionChip(true)]);
add('Track header', [k.trackHeader('Main')]);
add('Icons', Object.keys(ICONS).map(n => { const s = document.createElement('span'); s.title = n; s.innerHTML = icon(n); return s; }));
