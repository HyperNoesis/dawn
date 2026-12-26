/* Rejuvini, the living mark. One file, no dependencies, works in any app.
   Load it with a script tag (src="rejuvini-mark.js"), then write:
   <rejuvini-mark state="idle" size="96"></rejuvini-mark>
   state: (none) | idle | listening | thinking | speaking
   theme="light" for light surfaces. Add "badge" for the round sunrise disc.
   el.level = 0..1 feeds it live voice volume; el.level = null hands control back.
   One rule of motion, all from one centre: waves travel IN while it listens, OUT while it answers. */
(() => {
  if (!window.customElements || customElements.get('rejuvini-mark')) return;
  const G = {"master":{"body":"M710 380C710 529.1 589.1 650 440 650C393.7 650 350.1 638.3 312 617.8V890H170V380C170 230.9 290.9 110 440 110C589.1 110 710 230.9 710 380ZM562 380C562 312.6 507.4 258 440 258C372.6 258 318 312.6 318 380C318 447.4 372.6 502 440 502C507.4 502 562 447.4 562 380Z","ray":"M677.1 576.6 913.2 890H735.4L563.7 662.1C607.9 642.7 646.7 613.3 677.1 576.6Z","o":[440,380],"core":75.6,"wave":308,"orbit":83.7,"viewBox":"120 79 842 842","badge":"translate(100.94 113.79) scale(0.75641)"},"small":{"body":"M726 396C726 554 598 682 440 682C397.1 682 356.5 672.6 320 655.7V890H154V396C154 238 282 110 440 110C598 110 726 238 726 396ZM556 396C556 331.9 504.1 280 440 280C375.9 280 324 331.9 324 396C324 460.1 375.9 512 440 512C504.1 512 556 460.1 556 396Z","ray":"M704.7 609.4 916.2 890H708.3L572.2 709.3C624.3 687.3 669.7 652.8 704.7 609.4Z","o":[440,396],"core":71.9,"wave":340,"orbit":79.6,"viewBox":"114 79 842 842","badge":"translate(105.87 113.79) scale(0.75641)"}};
  const CSS = `
:host{display:inline-block;width:var(--rv-size,96px);height:var(--rv-size,96px);line-height:0;--rv-body:#F4EFE6;--rv-spark:#E9C27A}
:host([theme="light"]:not([badge])){--rv-body:#0F1730;--rv-spark:#9A6A12}
svg{display:block;width:100%;height:100%;overflow:visible}
.b{fill:var(--rv-body)}.s{fill:var(--rv-spark)}.eye{fill:var(--rv-eye,transparent)}
.core{transform:scale(var(--rv-core,1));transition:transform 90ms linear}
.w{fill:none;stroke:var(--rv-spark);stroke-width:18;opacity:0}
.o{fill:none;stroke:var(--rv-spark);stroke-width:34;stroke-linecap:round;opacity:0}
@keyframes breathe{0%,100%{transform:scale(.9)}50%{transform:scale(1.1)}}
@keyframes draw{0%{transform:scale(1.55);opacity:0}35%{opacity:.7}100%{transform:scale(1.02);opacity:0}}
@keyframes give{0%{transform:scale(1.02);opacity:.8}100%{transform:scale(1.55);opacity:0}}
@keyframes turn{to{transform:rotate(360deg)}}
@keyframes talk{0%,100%{transform:scale(.86)}20%{transform:scale(1.24)}38%{transform:scale(.98)}58%{transform:scale(1.32)}78%{transform:scale(.92)}}
:host([state="idle"]) .core{animation:breathe 4.2s ease-in-out infinite}
:host([state="listening"]) .w{animation:draw 1.9s cubic-bezier(.35,0,.2,1) infinite}
:host([state="speaking"]) .w{animation:give 1.6s cubic-bezier(.2,.6,.3,1) infinite}
:host([state]) .w2{animation-delay:.63s}:host([state]) .w3{animation-delay:1.26s}
:host([state="speaking"]:not([live])) .core{animation:talk 1.5s ease-in-out infinite}
:host([state="thinking"]) .core{transform:scale(.6)}
:host([state="thinking"]) .o{opacity:1;animation:turn 1.1s cubic-bezier(.5,.15,.5,.85) infinite}
@media (prefers-reduced-motion:reduce){:host .core,:host .w,:host .o{animation:none}
:host([state="listening"]) .w1{opacity:.55;transform:scale(1.12)}:host([state="speaking"]) .core{transform:scale(1.25)}:host([state="speaking"]) .w1{opacity:.55;transform:scale(1.3)}}`;
  class RejuviniMark extends HTMLElement {
    static get observedAttributes() { return ['size', 'badge']; }
    constructor() { super(); this.attachShadow({ mode: 'open' }); }
    connectedCallback() {
      if (Object.prototype.hasOwnProperty.call(this, 'level')) { const v = this.level; delete this.level; this.level = v; } // set before this file loaded
      this.render();
    }
    attributeChangedCallback() { if (this.isConnected) this.render(); }
    set level(v) {
      const live = v !== null && v !== undefined && !Number.isNaN(+v);
      this.toggleAttribute('live', live);
      if (live) this.style.setProperty('--rv-core', (0.92 + Math.min(1, Math.max(0, +v)) * 0.46).toFixed(3));
      else this.style.removeProperty('--rv-core');
    }
    render() {
      const size = parseFloat(this.getAttribute('size')) || 0, badge = this.hasAttribute('badge');
      if (size) this.style.setProperty('--rv-size', size + 'px');
      const g = G[size && size < (badge ? 80 : 48) ? 'small' : 'master'];
      const at = `translate(${g.o[0]} ${g.o[1]})`;
      const wave = (n) => `<circle class="w w${n}" r="${g.wave}"/>`;
      const mark = `<g transform="${at}">${wave(1)}${wave(2)}${wave(3)}</g>
<path class="b" d="${g.body}"/><path class="s" d="${g.ray}"/>
<g transform="${at}"><circle class="eye" r="${(g.core / 0.62 + 1).toFixed(1)}"/><circle class="s core" r="${g.core}"/><circle class="o" r="${g.orbit}" stroke-dasharray="${(g.orbit * 1.55).toFixed(0)} ${(g.orbit * 4.74).toFixed(0)}"/></g>`;
      const disc = `<defs><linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#070B16"/><stop offset=".55" stop-color="#0C1546"/><stop offset="1" stop-color="#1F3399"/></linearGradient>
<radialGradient id="h" cx=".5" cy="1.14" r=".62"><stop offset="0" stop-color="#FFE5AE"/><stop offset=".38" stop-color="#F4AE5C" stop-opacity=".92"/><stop offset=".64" stop-color="#B4609A" stop-opacity=".5"/><stop offset="1" stop-color="#5A45B0" stop-opacity="0"/></radialGradient>
<clipPath id="c"><circle cx="500" cy="500" r="500"/></clipPath></defs><circle cx="500" cy="500" r="500" fill="url(#s)"/><circle cx="500" cy="500" r="500" fill="url(#h)"/>`;
      this.shadowRoot.innerHTML = `<style>${CSS}</style><svg viewBox="${badge ? '0 0 1000 1000' : g.viewBox}" role="img" aria-label="Rejuvini">${badge ? `${disc}<g clip-path="url(#c)"><g transform="${g.badge}">${mark}</g></g>` : mark}</svg>`;
    }
  }
  customElements.define('rejuvini-mark', RejuviniMark);
})();
