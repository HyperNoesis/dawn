/* Text template library: finished, multi-layer title designs, built from layouts x skins x copy. Pure data and logic (no DOM),
   so it runs in Node tests and works offline. Every layer becomes an ordinary text or shape clip that can be edited. */
(function (root) {
  'use strict';
  /* [font, advance width per letter as a share of the size: mixed case, capitals] measured in Chromium */
  const em = (str, fk) => (str === str.toUpperCase() ? F[fk][2] : F[fk][1]);
  const F = { inter: ['Inter', 0.67, 0.82], mont: ['Montserrat', 0.71, 0.76], pop: ['Poppins', 0.65, 0.7], osw: ['Oswald', 0.51, 0.63], bebas: ['Bebas Neue', 0.44, 0.45], anton: ['Anton', 0.43, 0.47], arch: ['Archivo Black', 0.6, 0.76], alfa: ['Alfa Slab One', 0.66, 0.87],
    bang: ['Bangers', 0.42, 0.47], bungee: ['Bungee', 0.71, 0.71], right: ['Righteous', 0.57, 0.68], lob: ['Lobster', 0.47, 0.66], pac: ['Pacifico', 0.6, 0.9], dance: ['Dancing Script', 0.5, 0.75], great: ['Great Vibes', 0.4, 1.02], cav: ['Caveat', 0.44, 0.64], mark: ['Permanent Marker', 0.66, 0.75],
    play: ['Playfair Display', 0.54, 0.77], lora: ['Lora', 0.58, 0.75], cinzel: ['Cinzel', 0.63, 0.74], corm: ['Cormorant Garamond', 0.55, 0.81], dm: ['DM Serif Display', 0.51, 0.65], abril: ['Abril Fatface', 0.54, 0.66], space: ['Space Grotesk', 0.59, 0.79], sora: ['Sora', 0.69, 0.81], outfit: ['Outfit', 0.55, 0.81],
    orb: ['Orbitron', 0.81, 0.81], press: ['Press Start 2P', 1.01, 1.01], mono: ['JetBrains Mono', 0.62, 0.73], cour: ['Courier Prime', 0.62, 0.73], typew: ['Special Elite', 0.58, 0.69], luck: ['Luckiest Guy', 0.62, 0.66], fred: ['Fredoka', 0.56, 0.77], baloo: ['Baloo 2', 0.57, 0.66], creep: ['Creepster', 0.44, 0.45], teko: ['Teko', 0.45, 0.51], stal: ['Staatliches', 0.45, 0.45], jost: ['Jost', 0.57, 0.93] };
  /* skin: n, title font, sub font, ink (title), sub colour, accent, on-accent, motion in, motion out, loop, extra title style, caps */
  const S = (n, tf, sf, ink, soft, acc, on, aIn, aOut, aLoop, x, caps) => ({ n, tf, sf, ink, soft, acc, on, aIn, aOut, aLoop, x: x || {}, caps: !!caps });
  const SHADOW = { color: '#000000', op: .55, blur: 10, dx: 0, dy: 3 };
  const SKINS = {
    bold: S('Bold', 'anton', 'inter', '#ffffff', '#ffffff', '#FFD400', '#111111', 'cascade', 'fade', 'none', { shadow: SHADOW }, true),
    punch: S('Punch', 'arch', 'pop', '#ffffff', '#ffffff', '#FF3B30', '#ffffff', 'pop', 'pop', 'none', { stroke: '#000000', strokeW: 4 }, true),
    clean: S('Clean', 'inter', 'inter', '#ffffff', '#E8E8E8', '#ffffff', '#111111', 'rise', 'fade', 'none', { shadow: SHADOW }),
    gold: S('Gold', 'cinzel', 'corm', '#E8C57A', '#F6EEDC', '#D6AD70', '#17130D', 'words', 'fade', 'none', { shadow: SHADOW }),
    luxe: S('Luxe', 'play', 'jost', '#FBF6EA', '#D9CBA8', '#B8935A', '#ffffff', 'fade', 'fade', 'none', { italic: true }),
    neon: S('Neon', 'right', 'space', '#ffffff', '#BDF6FF', '#00E5FF', '#04121A', 'fade', 'fade', 'pulse', { glow: '#00E5FF' }, true),
    synth: S('Synthwave', 'orb', 'space', '#FF71CE', '#B967FF', '#01CDFE', '#12002B', 'glitch', 'zoom', 'none', { glow: '#FF2BD6' }, true),
    comic: S('Comic', 'bang', 'fred', '#FFE14D', '#ffffff', '#2F80ED', '#ffffff', 'bounce', 'pop', 'none', { stroke: '#000000', strokeW: 5 }, true),
    candy: S('Candy', 'luck', 'baloo', '#FF5C8A', '#ffffff', '#FFD6E2', '#8A1B46', 'bounce', 'pop', 'wave', { stroke: '#ffffff', strokeW: 5 }),
    script: S('Script', 'great', 'jost', '#ffffff', '#F3E9E4', '#E7A6A1', '#3B1D1B', 'type', 'fade', 'none', { shadow: SHADOW }),
    brush: S('Brush', 'mark', 'cav', '#ffffff', '#FFF3C4', '#FF7A00', '#111111', 'type', 'fade', 'none', { shadow: SHADOW }, true),
    hand: S('Handmade', 'pac', 'cav', '#FFF8E7', '#ffffff', '#3BB273', '#ffffff', 'words', 'fade', 'none', { shadow: SHADOW }),
    retro: S('Retro', 'lob', 'jost', '#FFC15E', '#FFF1D6', '#E4572E', '#FFF1D6', 'slide', 'slide', 'none', { shadow: { color: '#7A2E12', op: 1, blur: 0, dx: 3, dy: 3 } }),
    poster: S('Poster', 'alfa', 'osw', '#F4EBD9', '#F4EBD9', '#C0392B', '#F4EBD9', 'zoom', 'fade', 'none', { shadow: { color: '#1B3A4B', op: 1, blur: 0, dx: 4, dy: 4 } }, true),
    editorial: S('Editorial', 'dm', 'inter', '#ffffff', '#D7D7D7', '#111111', '#ffffff', 'rise', 'fade', 'none', { shadow: SHADOW }),
    magazine: S('Magazine', 'abril', 'jost', '#ffffff', '#ffffff', '#E63946', '#ffffff', 'left', 'left', 'none', { shadow: SHADOW }),
    tech: S('Tech', 'space', 'mono', '#ffffff', '#9CFFB0', '#19C37D', '#04150D', 'type', 'fade', 'none', { shadow: SHADOW }),
    terminal: S('Terminal', 'mono', 'cour', '#39FF14', '#B6FFAA', '#0B1F0B', '#39FF14', 'type', 'fade', 'blink', { glow: '#1E8F0C' }),
    pixel: S('Pixel', 'press', 'mono', '#ffffff', '#FFE14D', '#7B2FF7', '#ffffff', 'type', 'pop', 'none', { stroke: '#000000', strokeW: 4 }, true),
    sport: S('Sport', 'teko', 'osw', '#ffffff', '#C9F31D', '#C9F31D', '#10130A', 'right', 'left', 'none', { italic: true, shadow: SHADOW }, true),
    news: S('Newsroom', 'osw', 'inter', '#ffffff', '#ffffff', '#C8102E', '#ffffff', 'left', 'fade', 'none', {}, true),
    corp: S('Corporate', 'mont', 'inter', '#ffffff', '#DCE7FF', '#1D4ED8', '#ffffff', 'slide', 'fade', 'none', { shadow: SHADOW }),
    calm: S('Calm', 'outfit', 'outfit', '#F5FBF9', '#CFE9E1', '#7FB7A4', '#0F2A22', 'fade', 'fade', 'none', { shadow: SHADOW }),
    horror: S('Horror', 'creep', 'typew', '#E10600', '#ffffff', '#1A0000', '#E10600', 'glitch', 'fade', 'shake', { stroke: '#000000', strokeW: 3 }, true),
    paper: S('Paper', 'typew', 'cour', '#ffffff', '#EDE6D6', '#EDE6D6', '#2B2620', 'type', 'fade', 'none', { shadow: SHADOW }),
    pastel: S('Pastel', 'fred', 'jost', '#D7C6FF', '#FFF4FB', '#B8F2E6', '#24403A', 'pop', 'fade', 'none', { stroke: '#3A2D5C', strokeW: 4 }),
    fire: S('Fire', 'stal', 'osw', '#FFB000', '#ffffff', '#FF4D00', '#ffffff', 'zoom', 'zoom', 'pulse', { glow: '#FF4D00' }, true),
    ice: S('Ice', 'sora', 'sora', '#E6FBFF', '#A8E6FF', '#3AB7FF', '#001B2E', 'cascade', 'fade', 'none', { glow: '#3AB7FF' }),
    mono: S('Monochrome', 'bebas', 'jost', '#ffffff', '#BDBDBD', '#ffffff', '#000000', 'cascade', 'slide', 'none', { shadow: SHADOW }, true),
    block: S('Block', 'bungee', 'inter', '#ffffff', '#ffffff', '#111111', '#ffffff', 'pop', 'pop', 'none', { stroke: '#FF2D92', strokeW: 4 }, true)
  };
  /* category: skins it suits, layouts it suits, and copy [title, second line] */
  const C = (n, skins, layouts, copy) => ({ n, skins: skins.split(' '), layouts: layouts.split(' '), copy: copy.map((q) => q.split('|')) });
  const CATS = [
    C('Titles', 'bold clean gold editorial mono poster luxe magazine', 'stack kicker bar framed outline duo', ['THE BEGINNING|A short story', 'CHAPTER ONE|Where it starts', 'BIG IDEA|And why it matters', 'THE JOURNEY|Part one', 'UNTOLD|The real story', 'NEW SEASON|Starts today', 'DAY ONE|No looking back', 'THE REVEAL|Watch closely']),
    C('Openers', 'punch bold neon synth fire ice block sport', 'kicker outline duo band burst bar', ['WATCH THIS|Till the end', 'WAIT FOR IT|Trust me', 'STOP SCROLLING|You need this', 'HEY YOU|Yes, you', 'PLOT TWIST|Nobody saw it', 'STORY TIME|Sit down', 'HOT TAKE|Hear me out', 'READY?|Here we go']),
    C('Lower thirds', 'clean corp news luxe mono calm sport tech gold editorial magazine neon ice paper poster retro fire', 'lower lowerbar lowerline', ['Ada Okafor|Founder and CEO', 'Tunde Bello|Creative Director', 'Dr. Grace Eze|Health Specialist', 'Kemi Adeyemi|Host', 'Ibrahim Musa|Field Reporter', 'Chidi Nwosu|Product Lead', 'Sam Carter|Photographer', 'Lina Torres|Guest Speaker']),
    C('Captions', 'bold punch clean comic candy tech paper calm', 'caption boxed marker', ['this changed everything|save it for later', 'no way this worked|I was shocked', 'here is the trick|nobody tells you', 'watch what happens|keep looking', 'my honest opinion|take it or not', 'step by step|follow along', 'the best part|is coming up', 'you asked for it|so here it is']),
    C('Subscribe', 'punch comic bold block neon candy clean fire', 'cta burst band', ['ENJOYED THIS?|Subscribe', 'WANT MORE?|Follow', 'DON\'T MISS OUT|Turn on alerts', 'JOIN THE FAM|Subscribe now', 'PART TWO?|Comment YES', 'HELPFUL?|Save this post', 'SHARE IT|Send to a friend', 'NEW EVERY WEEK|Follow for more']),
    C('Social', 'clean candy neon corp pastel mono hand ice', 'cta lower boxed', ['@yourhandle|Follow me', '@yourbrand|Instagram', '@yourname|TikTok', 'Your Channel|YouTube', 'Link in bio|Tap to open', 'DM us|We reply fast', 'yoursite.com|Visit today', 'Join the chat|WhatsApp']),
    C('Quotes', 'gold luxe editorial script hand calm paper magazine', 'quote framed stack', ['Start before you are ready|Unknown', 'Small steps still move you|Daily note', 'Make it simple|Then make it better', 'You are not behind|Keep going', 'Done beats perfect|Creator rule', 'Stay curious always|Note to self', 'Good things take time|A reminder', 'Be the energy you want|Today']),
    C('Sale and promo', 'punch bold fire poster block comic sport retro', 'burst band cta duo outline', ['MEGA SALE|Up to 50% off', 'FLASH DEAL|Today only', 'NEW IN|Shop the drop', 'FREE DELIVERY|This week', 'BUY 1 GET 1|While stocks last', 'RESTOCKED|Order now', 'BLACK FRIDAY|Biggest yet', 'PRE-ORDER|Limited units']),
    C('Events', 'gold poster retro neon luxe synth corp fire', 'framed kicker band bar', ['LIVE TONIGHT|8 PM', 'SAVE THE DATE|24 August', 'GRAND OPENING|This Saturday', 'CONFERENCE|Register now', 'WEBINAR|Free to join', 'OPEN MIC|Doors at 6', 'FUNDRAISER|Come and give', 'LAUNCH PARTY|You are invited']),
    C('Celebrations', 'candy gold pastel script comic hand retro luxe', 'stack burst framed duo', ['HAPPY BIRTHDAY|Make a wish', 'CONGRATS|You did it', 'JUST MARRIED|Forever starts now', 'HAPPY NEW YEAR|Cheers to you', 'MERRY CHRISTMAS|With love', 'EID MUBARAK|Peace and joy', 'HAPPY EASTER|He is risen', 'GRADUATED|Class of 2026']),
    C('Church and faith', 'gold calm luxe editorial script clean ice corp', 'framed stack quote band', ['SUNDAY SERVICE|Join us at 9 AM', 'GRACE|Is enough for you', 'PRAYER NIGHT|Friday 10 PM', 'THANKSGIVING|Come with joy', 'BE STILL|And know', 'FAITH OVER FEAR|This week', 'YOUTH SUNDAY|All are welcome', 'TESTIMONY|He did it']),
    C('Vlog and travel', 'hand brush retro calm editorial pastel magazine clean', 'kicker stack marker outline', ['LAGOS|A day in the city', 'ROAD TRIP|Day 1', 'MY ROUTINE|5 AM start', 'WEEKEND|Come with me', 'HIDDEN GEM|You should visit', 'BEACH DAY|Finally', 'MOVING IN|New chapter', 'ABUJA|First visit']),
    C('Food', 'retro hand brush poster candy calm comic luxe', 'kicker burst boxed duo', ['JOLLOF RICE|The easy way', 'TASTE TEST|Honest review', 'RECIPE|In 60 seconds', 'STREET FOOD|Best spot', 'YUM!|Try this', 'CHEF\'S PICK|Tonight', 'HOMEMADE|From scratch', 'MENU|What we serve']),
    C('Fitness and sport', 'sport fire bold mono punch block ice news', 'outline duo band lowerbar', ['NO DAYS OFF|Week 4', 'GAME DAY|Lets go', 'LEG DAY|Do not skip', 'NEW RECORD|Personal best', 'FINAL SCORE|2 - 1', 'MATCH RECAP|Highlights', 'WARM UP|5 minutes', 'CHALLENGE|30 days']),
    C('News', 'news corp mono editorial clean tech bold paper', 'lowerbar band lower kicker', ['BREAKING|Story developing', 'JUST IN|More to follow', 'HEADLINES|This evening', 'UPDATE|What we know', 'EXCLUSIVE|Only here', 'INTERVIEW|Full conversation', 'REPORT|From the ground', 'ALERT|Please note']),
    C('Education', 'tech clean corp calm hand paper ice pastel', 'kicker bar boxed list', ['LESSON 1|The basics', 'DID YOU KNOW?|Quick fact', 'HOW TO|In three steps', 'TIP OF THE DAY|Write it down', 'QUIZ TIME|Pause and answer', 'MYTH OR FACT|You decide', 'KEY POINTS|Remember these', 'RECAP|What we learned']),
    C('Tech and gaming', 'pixel terminal synth neon tech block ice horror', 'outline bar boxed duo', ['LEVEL UP|New rank', 'GAME OVER|Try again', 'UNBOXING|First look', 'NEW UPDATE|Patch notes', 'VICTORY|GG', 'SPEEDRUN|Any percent', 'REVIEW|Worth it?', 'SYSTEM ONLINE|Booting up']),
    C('Countdown and lists', 'bold punch neon mono fire comic clean sport', 'burst list outline band', ['TOP 5|Ranked', 'NUMBER 1|The winner', '3 MISTAKES|Avoid these', '7 DAYS LEFT|Do not miss it', 'STEP 2|Keep going', 'COMING SOON|Stay tuned', '10 SECONDS|Get ready', 'FINAL PART|The ending']),
    C('End screens', 'clean gold mono corp calm neon editorial retro', 'stack cta framed bar', ['THANK YOU|For watching', 'THE END|For now', 'SEE YOU SOON|Same time next week', 'BYE!|Stay safe', 'TO BE CONTINUED|Part two soon', 'THAT IS A WRAP|Credits below', 'WATCH NEXT|Tap the video', 'MADE BY|Your name here'])
  ];

  /* ---------- layouts: build layers in 360-wide units around the anchor ---------- */
  const fit = (str, font, max, wide) => Math.max(10, Math.min(max, Math.floor((wide || 292) / Math.max(1, str.length * em(str, font)))));
  const font = (k) => '"GF ' + F[k][0] + '", sans-serif';
  function tools(sk, seq) {
    const cased = (s) => (sk.caps ? s.toUpperCase() : s);
    const text = (str, fk, size, y, extra, o) => Object.assign({ kind: 'text', str, x: 0, y, delay: 0, aIn: sk.aIn, aOut: sk.aOut, aLoop: 'none', t: Object.assign({ font: font(fk), size, color: sk.ink, stroke: '', strokeW: 3, bg: '', bgOp: 1, glow: '', bold: true, italic: false, align: 'center', boxW: .9, lineH: 1.15, spacing: 0 }, extra) }, o);
    const title = (s, y, max, o, extra) => text(cased(s), sk.tf, fit(cased(s), sk.tf, max), y, Object.assign({}, sk.x, extra), Object.assign({ aLoop: sk.aLoop }, o));
    const sub = (s, y, max, o, extra) => text(s, sk.sf, fit(s, sk.sf, max, 280), y, Object.assign({ color: sk.soft, bold: false, shadow: SHADOW }, extra), Object.assign({ delay: .25, aIn: seq }, o));
    const chip = (s, y, max, o, extra) => text(s, sk.sf, fit(s, sk.sf, max, 250), y, Object.assign({ color: sk.on, bg: sk.acc, bgR: .5, bgPad: .5 }, extra), Object.assign({ delay: .2, aIn: 'pop' }, o));
    const shape = (kind, y, w, h, o, fill) => Object.assign({ kind: 'shape', shape: kind, x: 0, y, w, h, fill: fill || sk.acc, delay: 0, aIn: 'fade', aOut: 'fade', aLoop: 'none' }, o);
    return { text, title, sub, chip, shape, cased };
  }
  /* n -> [name, default vertical anchor (share of height), build(tools, sk, a, b) -> layers] */
  const LAYOUTS = {
    stack: ['Stack', 0, (k, sk, a, b) => { const t = k.title(a, -14, 52); return [t, k.sub(b, t.t.size * .5 + 8, 20)]; }],
    kicker: ['Kicker', 0, (k, sk, a, b) => { const t = k.title(a, 14, 56); return [k.sub(b.toUpperCase(), -t.t.size * .5 - 10, 16, { delay: 0 }, { color: sk.acc === '#111111' || sk.acc === '#1A0000' || sk.acc === '#0B1F0B' ? sk.soft : sk.acc, bold: true, spacing: 2 }), t]; }],
    bar: ['Underline bar', 0, (k, sk, a, b) => { const t = k.title(a, -22, 50), y = -22 + t.t.size * .66 + 8; return [t, k.shape('rectangle', y, .26, .012, { delay: .15, aIn: 'slide' }), k.sub(b, y + 24, 20)]; }],
    framed: ['Framed', 0, (k, sk, a, b) => { const t = k.title(a, -12, 42), s = t.t.size, sy = -12 + s * .62 + 18; return [k.shape('line', -12 - s * .66 - 12, .6, .02, { aIn: 'left', width: 2 }), t, k.sub(b, sy, 18), k.shape('line', sy + 30, .6, .02, { aIn: 'right', width: 2 })]; }],
    boxed: ['Boxed', 0, (k, sk, a, b) => { const t = k.title(a, -20, 40, { aLoop: 'none' }, { color: sk.on, bg: sk.acc, stroke: '', glow: '', shadow: null, bgR: .12, bgPad: .35 }); return [t, k.sub(b, -20 + t.t.size * .75 + 24, 20)]; }],
    outline: ['Outline', 0, (k, sk, a, b) => { const t = k.title(a, -20, 66, {}, { stroke: sk.x.stroke || '#000000', strokeW: 5 }); return [t, k.chip(b, -20 + t.t.size * .62 + 26, 18)]; }],
    duo: ['Two tone', 0, (k, sk, a, b) => { const t = k.title(a, -20, 50); const u = k.text(k.cased(b), sk.tf, fit(k.cased(b), sk.tf, 34), -20 + t.t.size * .6 + 28, Object.assign({}, sk.x, { color: sk.soft === sk.ink ? (sk.acc === '#111111' ? '#FFD400' : sk.acc) : sk.soft }), { delay: .3, aIn: 'words' }); return [t, u]; }],
    band: ['Banner', 0, (k, sk, a, b) => { const t = k.title(a, -6, 44, { delay: .15 }, { color: sk.on, stroke: '', glow: '', shadow: null }); return [k.shape('rectangle', -6, 1, .2, { aIn: 'left', aOut: 'fade' }), t, k.sub(b, 56, 20, { delay: .35 })]; }],
    burst: ['Burst', -.04, (k, sk, a, b) => { const t = k.title(a, 0, 46, { delay: .12 }, { stroke: '#000000', strokeW: 5 }); return [k.shape('star', 0, .92, .92, { aIn: 'spin', aOut: 'pop', alpha: .9 }), t, k.chip(b, 112, 22, { delay: .35 }, { color: '#111111', bg: '#ffffff' })]; }],
    lower: ['Name boxes', .3, (k, sk, a, b) => { const n = k.text(a, sk.tf, fit(a, sk.tf, 24, 230), 0, { color: sk.on, bg: sk.acc, bgR: .08, bgPad: .4 }, { x: -.14, aIn: 'left', aOut: 'left' }); return [n, k.text(b, sk.sf, fit(b, sk.sf, 14, 230), n.t.size * 1.05 + 14, { color: '#111111', bg: '#ffffff', bgR: .1, bold: false }, { x: -.14, delay: .2, aIn: 'left', aOut: 'left' })]; }],
    lowerbar: ['Name bar', .31, (k, sk, a, b) => [k.shape('rectangle', 6, 1, .19, { aIn: 'left', aOut: 'left', alpha: .88 }, '#10131A'), k.shape('rectangle', -30, 1, .014, { aIn: 'right', delay: .1 }), k.text(k.cased(a), sk.tf, fit(k.cased(a), sk.tf, 26, 270), -8, { color: '#ffffff' }, { delay: .2, aIn: 'slide' }), k.text(b, sk.sf, fit(b, sk.sf, 15, 270), 24, { color: '#D6D9E0', bold: false }, { delay: .35, aIn: 'fade' })]],
    lowerline: ['Name line', .3, (k, sk, a, b) => { const n = k.title(a, -8, 30, { aIn: 'rise', aLoop: 'none' }), y = -8 + n.t.size * .66 + 6; return [n, k.shape('rectangle', y, .5, .008, { aIn: 'left', delay: .15 }), k.sub(b, y + 18, 15, { delay: .3 })]; }],
    caption: ['Caption', .3, (k, sk, a, b) => [k.text(a, sk.tf, 24, 0, Object.assign({ boxW: .8 }, sk.x, { color: '#ffffff', bg: '#000000', bgOp: .62 }), { aIn: 'words' }), k.sub(b, 68, 15, { delay: .6 })]],
    marker: ['Highlighter', .28, (k, sk, a, b) => { const size = fit(a, sk.sf, 26, 280); return [k.text(a, sk.sf, size, 0, { color: sk.on, bg: sk.acc, bgR: .05, bgPad: .3 }, { aIn: 'type' }), k.sub(b, size * 1.15 + 16, 17, { delay: .5 })]; }],
    cta: ['Button', .12, (k, sk, a, b) => { const t = k.title(a, -30, 40), y = -30 + t.t.size * .62 + 36; return [t, k.chip(b, y, 26, { aLoop: 'pulse' }, { bgR: 1, bgPad: .6 }), k.shape('arrow', y + 56, .14, .07, { aIn: 'bounce', rot: -90, delay: .4 }, '#ffffff')]; }],
    quote: ['Quote', 0, (k, sk, a, b) => { const size = Math.min(30, fit(a, sk.tf, 30, 520)); const lines = Math.max(1, Math.ceil(a.length * em(a, sk.tf) * size / 300)), half = lines * size * .6; return [k.text('“', 'play', 90, -half - 40, { color: sk.acc === '#111111' ? '#ffffff' : sk.acc }), k.text(a, sk.tf, size, 0, Object.assign({ boxW: .84 }, sk.x, { bold: false, lineH: 1.2 }), { aIn: 'words', delay: .15 }), k.sub('— ' + b, half + 30, 16, { delay: .8 })]; }],
    list: ['Checklist', 0, (k, sk, a, b) => { const t = k.title(a, -66, 36); return [t].concat([b, 'Add your point', 'And one more'].map((s, i) => k.text('✓  ' + s, sk.sf, fit(s, sk.sf, 19, 250), -2 + i * 46, { color: sk.on, bg: sk.acc, bgR: .3, bold: false }, { delay: .3 + i * .35, aIn: 'left' }))); }]
  };

  const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  let cache = null;
  function all() {
    if (cache) return cache; cache = [];
    CATS.forEach((c) => {
      const names = c.layouts[0].indexOf('lower') === 0, extra = names ? [] : (c.n === 'Captions' ? ['stack', 'kicker'] : ['framed', 'duo', 'kicker', 'boxed', 'band', 'stack']).filter((l) => !c.layouts.includes(l)).slice(0, 2);
      const combos = []; c.layouts.concat(extra).forEach((l, li) => c.skins.forEach((s, si) => combos.push({ l, s, key: ((si + li * 3) % c.skins.length) * 100 + li })));
      combos.sort((a, b) => a.key - b.key);
      combos.slice(0, 56).forEach((q, i) => {
        const cp = c.copy[(i + Math.floor(i / c.copy.length)) % c.copy.length], n = cp[0] + ' · ' + SKINS[q.s].n + ' ' + LAYOUTS[q.l][0].toLowerCase();
        cache.push({ id: slug(c.n + ' ' + q.l + ' ' + q.s), n, cat: c.n, layout: q.l, skin: q.s, a: cp[0], b: cp[1], tags: slug(c.n + ' ' + LAYOUTS[q.l][0] + ' ' + SKINS[q.s].n + ' ' + cp.join(' ')).replace(/-/g, ' ') });
      });
    });
    return cache;
  }
  const byId = (id) => all().find((t) => t.id === id) || null;
  const layers = (tp) => { const sk = SKINS[tp.skin], seq = sk.aIn === 'type' ? 'type' : 'fade'; return LAYOUTS[tp.layout][2](tools(sk, seq), sk, tp.a, tp.b); };

  /* Turn a template into clips. M is EdModel. Positions are stored as shares of the canvas, sizes shrink on wide canvases. */
  function clips(M, tp, start, ratio, dur) {
    const r = M.ratioOf(ratio), hw = r.h / r.w, k = hw >= 1.5 ? 1 : hw >= 1 ? .86 : hw >= .7 ? .7 : .52, anchor = hw < 1 ? Math.min(LAYOUTS[tp.layout][1], .2) : LAYOUTS[tp.layout][1], len = dur || 3.5, group = M.uid('g');
    const yOf = (u) => anchor + (u * k) / (360 * hw);
    return layers(tp).map((q) => {
      const at = start + (q.delay || 0); let c;
      if (q.kind === 'text') {
        const t = JSON.parse(JSON.stringify(q.t)); t.size = Math.round(t.size * k * 10) / 10; if (!t.shadow) delete t.shadow;
        c = M.textClip(at, q.str, t);
      } else {
        c = M.shapeClip(at, q.shape); c.shape.fill = q.fill; c.shape.w = q.w === 1 ? 1.04 : q.w * k; c.shape.h = q.h * k; if (q.shape === 'line') c.shape.strokeW = q.width || 4;
        c.tf.r = q.rot || 0; c.tf.o = q.alpha == null ? 1 : q.alpha;
      }
      c.dur = Math.max(.5, len - (q.delay || 0)); c.aIn = q.aIn; c.aOut = q.aOut; c.aLoop = q.kind === 'text' ? q.aLoop : 'none'; c.aDur = .5;
      c.tf.x = q.x || 0; c.tf.y = yOf(q.y); c.group = group; c.tpl = tp.id; return c;
    });
  }
  const fontsOf = (tp) => Array.from(new Set(layers(tp).filter((q) => q.kind === 'text').map((q) => /"GF ([^"]+)"/.exec(q.t.font)[1])));
  const api = { all, byId, layers, clips, fontsOf, cats: () => CATS.map((c) => c.n), SKINS, LAYOUTS };
  root.EdTplLib = api; if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
