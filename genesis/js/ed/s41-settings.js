/* 2.20: F628 UI languages (part), F632 low-data mode, F633 heat saver (battery saver is B32), F635 diagnostics report, F638 desktop install. */
(function (g) {
  'use strict';
  const LANGS = [['en', 'English'], ['fr', 'Français'], ['es', 'Español'], ['pt', 'Português']];
  /* [English, French, Spanish, Portuguese]. Only the main screens; anything not listed stays in English. */
  const T = [
    ['Media', 'Médias', 'Medios', 'Mídia'], ['Text', 'Texte', 'Texto', 'Texto'], ['Audio', 'Audio', 'Audio', 'Áudio'], ['Effects', 'Effets', 'Efectos', 'Efeitos'], ['Captions', 'Sous-titres', 'Subtítulos', 'Legendas'], ['Ratio', 'Format', 'Formato', 'Formato'], ['Stickers', 'Autocollants', 'Stickers', 'Figurinhas'], ['Overlay', 'Superposition', 'Superposición', 'Sobreposição'], ['Filters', 'Filtres', 'Filtros', 'Filtros'], ['Adjust', 'Réglages', 'Ajustes', 'Ajustes'], ['Brand', 'Marque', 'Marca', 'Marca'],
    ['New project', 'Nouveau projet', 'Nuevo proyecto', 'Novo projeto'], ['Help', 'Aide', 'Ayuda', 'Ajuda'], ['Cancel', 'Annuler', 'Cancelar', 'Cancelar'], ['Create', 'Créer', 'Crear', 'Criar'], ['Done', 'Terminé', 'Listo', 'Concluído'], ['Close', 'Fermer', 'Cerrar', 'Fechar'], ['Delete', 'Supprimer', 'Eliminar', 'Excluir'], ['Rename', 'Renommer', 'Renombrar', 'Renomear'], ['Duplicate', 'Dupliquer', 'Duplicar', 'Duplicar'], ['Split', 'Diviser', 'Dividir', 'Dividir'], ['Copy', 'Copier', 'Copiar', 'Copiar'], ['Paste', 'Coller', 'Pegar', 'Colar'], ['Speed', 'Vitesse', 'Velocidad', 'Velocidade'], ['Volume', 'Volume', 'Volumen', 'Volume'], ['Undo', 'Annuler', 'Deshacer', 'Desfazer'], ['Redo', 'Rétablir', 'Rehacer', 'Refazer'],
    ['Export', 'Exporter', 'Exportar', 'Exportar'], ['Export video', 'Exporter la vidéo', 'Exportar vídeo', 'Exportar vídeo'], ['Resolution', 'Résolution', 'Resolución', 'Resolução'], ['Frame rate', 'Images par seconde', 'Fotogramas por segundo', 'Quadros por segundo'], ['Quality', 'Qualité', 'Calidad', 'Qualidade'], ['Smaller', 'Plus petit', 'Más pequeño', 'Menor'], ['Recommended', 'Recommandé', 'Recomendado', 'Recomendado'], ['Higher', 'Supérieure', 'Superior', 'Superior'], ['Range', 'Plage', 'Intervalo', 'Intervalo'], ['Codec', 'Codec', 'Códec', 'Codec'], ['Size', 'Taille', 'Tamaño', 'Tamanho'], ['Time', 'Durée', 'Tiempo', 'Tempo'], ['Free space', 'Espace libre', 'Espacio libre', 'Espaço livre'], ['Queue', 'File d’attente', 'Cola', 'Fila'], ['Add to queue', 'Ajouter à la file', 'Añadir a la cola', 'Adicionar à fila'], ['Sound only', 'Son seulement', 'Solo sonido', 'Só o som'], ['Cover', 'Couverture', 'Portada', 'Capa'], ['Make GIF', 'Créer un GIF', 'Crear GIF', 'Criar GIF'], ['Save to device', 'Enregistrer sur l’appareil', 'Guardar en el dispositivo', 'Salvar no aparelho'], ['Share', 'Partager', 'Compartir', 'Compartilhar'], ['Your video is ready', 'Votre vidéo est prête', 'Tu vídeo está listo', 'Seu vídeo está pronto'],
    ['Settings', 'Paramètres', 'Configuración', 'Configurações'], ['Language', 'Langue', 'Idioma', 'Idioma'], ['Low data', 'Données réduites', 'Pocos datos', 'Poucos dados'], ['Battery and heat saver', 'Économie de batterie et chaleur', 'Ahorro de batería y calor', 'Economia de bateria e calor'], ['Auto', 'Auto', 'Auto', 'Auto'], ['On', 'Activé', 'Activado', 'Ligado'], ['Off', 'Désactivé', 'Desactivado', 'Desligado'], ['Display and feel', 'Affichage et ressenti', 'Pantalla y tacto', 'Tela e toque'], ['Reduce motion', 'Réduire les animations', 'Reducir movimiento', 'Reduzir movimento'], ['Install app', 'Installer l’application', 'Instalar la app', 'Instalar o app'], ['Copy report', 'Copier le rapport', 'Copiar informe', 'Copiar relatório'], ['Save report', 'Enregistrer le rapport', 'Guardar informe', 'Salvar relatório']
  ];
  const table = (lang) => { const i = LANGS.findIndex((l) => l[0] === lang); return new Map(i > 0 ? T.map((r) => [r[0], r[i]]) : []); };
  const pickLang = (saved, nav) => { const id = saved || String(nav || 'en').slice(0, 2).toLowerCase(); return LANGS.some((l) => l[0] === id) ? id : 'en'; };
  const lowData = (mode, conn) => (mode === 'on' ? true : mode === 'off' ? false : !!(conn && (conn.saveData || /(^|-)2g$/.test(conn.effectiveType || ''))));
  /* numbers and settings only: never project names, file names or text the person typed */
  function report(d) {
    return ['Genesis Editor report ' + d.time, 'Browser: ' + d.ua, 'Screen: ' + d.screen + ' | cores ' + d.cores + ' | memory GB ' + d.memory, 'Network: ' + d.network + ' | low data ' + (d.low ? 'on' : 'off'), 'Battery: ' + d.battery, 'Storage: ' + d.storage, 'Encoders: ' + d.encoders, 'WebGL2 ' + d.webgl2 + ' | WebGPU ' + d.webgpu + ' | isolated ' + d.isolated, 'Project: ' + d.project, 'Errors (' + d.errors.length + '):', ...d.errors.map((e) => '  ' + e)].join('\n');
  }
  const api = { LANGS, T, table, pickLang, lowData, report }; g.Ed41 = api; if (typeof module !== 'undefined') module.exports = api;

  if (typeof document === 'undefined') return;
  const read = (k, d) => { try { return localStorage.getItem(k) || d; } catch (_) { return d; } };
  const write = (k, v) => { try { localStorage.setItem(k, v); } catch (_) { /* not saved */ } };
  const errors = [];
  const note = (m) => { errors.push(new Date().toISOString().slice(11, 19) + ' ' + String(m).replace(/(blob|https?):\S+/g, '$1:…').slice(0, 200)); if (errors.length > 20) errors.shift(); };
  g.addEventListener('error', (e) => { if (e.message) note(e.message); });
  g.addEventListener('unhandledrejection', (e) => note((e.reason && e.reason.message) || e.reason || 'rejected'));

  /* ---------- F632: ask before a large download ---------- */
  const isLow = () => lowData(read('genesis.lowdata', 'auto'), navigator.connection);
  g.EdNet = { low: isLow, async gate(what, size) {
    if (!isLow() || !g.EdUI) return;
    if (!(await g.EdUI.confirmBox('Low data is on', what + ' may download ' + size + ' if it is not on this device yet. Continue?'))) throw new Error('Not downloaded. Low data is on.');
  } };

  const U = g.EdUI; if (!U) return;
  const { h, S, toast } = U;

  /* ---------- F628: translate exact matches in the app's own labels, never typed content ---------- */
  const lang = pickLang(read('genesis.lang', ''), read('genesis.lang', '') ? '' : 'en'), words = table(lang);
  if (words.size) {
    document.documentElement.lang = lang;
    const SKIP = '.pmeta b, #pname, .clip, textarea, script, style';
    const text = (n) => { const v = n.nodeValue, k = v.trim(), to = words.get(k); if (to && to !== k && n.parentElement && !n.parentElement.closest(SKIP)) n.nodeValue = v.replace(k, to); };
    const walk = (node) => {
      if (node.nodeType === 3) { text(node); return; } if (node.nodeType !== 1) return;
      const w = document.createTreeWalker(node, 4); let n; const all = []; while ((n = w.nextNode())) all.push(n); all.forEach(text);
    };
    walk(document.body);
    new MutationObserver((recs) => recs.forEach((r) => (r.type === 'characterData' ? text(r.target) : r.addedNodes.forEach(walk)))).observe(document.body, { childList: true, subtree: true, characterData: true });
  }

  /* ---------- F633: heat. A serious or critical reading switches the saver on (Chrome only). ---------- */
  if (g.PressureObserver) { try { new g.PressureObserver((r) => { const s = r[r.length - 1].state; if (g.Ed121UI && g.Ed121UI.setHot) g.Ed121UI.setHot(s === 'serious' || s === 'critical'); }).observe('cpu', { sampleInterval: 5000 }).catch(() => {}); } catch (_) { /* not available */ } }

  /* ---------- F635 ---------- */
  async function collect() {
    const E = g.EdExport, caps = E ? await E.capabilities((S.p && S.p.ratio) || '9:16').catch(() => null) : null;
    let storage = 'unknown', battery = 'not exposed';
    try { const q = await navigator.storage.estimate(); storage = Math.round(q.usage / 1e6) + ' MB used of ' + Math.round(q.quota / 1e6) + ' MB'; } catch (_) { /* unknown */ }
    try { const b = await navigator.getBattery(); battery = Math.round(b.level * 100) + '%' + (b.charging ? ' charging' : ''); } catch (_) { /* unknown */ }
    let gl = false; try { gl = !!document.createElement('canvas').getContext('webgl2'); } catch (_) { gl = false; }
    const c = navigator.connection, p = S.p;
    return report({ time: new Date().toISOString(), ua: navigator.userAgent, screen: screen.width + 'x' + screen.height + ' @' + (g.devicePixelRatio || 1), cores: navigator.hardwareConcurrency || '?', memory: navigator.deviceMemory || '?', network: (navigator.onLine ? 'online' : 'offline') + (c ? ' ' + c.effectiveType : ''), low: isLow(), battery, storage,
      encoders: caps && caps.mp4 ? caps.codec + ' up to ' + caps.maxRes + 'p, audio ' + (caps.audio ? caps.audio.name : 'none') : 'no MP4', webgl2: gl, webgpu: !!navigator.gpu, isolated: !!g.crossOriginIsolated,
      project: p ? p.ratio + ', ' + p.tracks.length + ' tracks, ' + p.tracks.reduce((n, t) => n + t.clips.length, 0) + ' clips, ' + g.EdModel.duration(p).toFixed(1) + ' s' : 'none open', errors });
  }

  /* ---------- F638 ---------- */
  let installer = null;
  g.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installer = e; });
  g.addEventListener('appinstalled', () => { installer = null; });

  /* the rows added to the Help dialog */
  api.settingsBox = function () {
    const box = h('div', { 'data-ctl': 's41' });
    const chips = (label, key, opts, cur, after) => [h('p', { class: 'mut' }, label), h('div', { class: 'chips', 'data-set': key }, opts.map(([v, n]) => h('button', { class: 'chip' + (v === cur ? ' on' : ''), 'aria-pressed': String(v === cur), 'data-v': v, onclick: () => { write(key, v); after(); } }, n)))];
    const draw = () => {
      box.textContent = '';
      box.append(...chips('Language', 'genesis.lang', LANGS, lang, () => location.reload()), ...chips('Low data', 'genesis.lowdata', [['auto', 'Auto'], ['on', 'On'], ['off', 'Off']], read('genesis.lowdata', 'auto'), draw),
        h('div', { class: 'chips' }, g.Ed121UI ? h('button', { class: 'chip', 'data-act': 'saver', onclick: () => { const m = box.closest('.modal'); if (m) m.remove(); g.Ed121UI.openSaver(); } }, 'Battery and heat saver') : ''),
        h('div', { class: 'chips' }, h('button', { class: 'chip', 'data-act': 'report-copy', onclick: async () => { const t = await collect(); try { await navigator.clipboard.writeText(t); toast('Report copied'); } catch (_) { toast('Could not copy. Use Save report.'); } } }, 'Copy report'),
          h('button', { class: 'chip', 'data-act': 'report-save', onclick: async () => { const a = h('a', { href: URL.createObjectURL(new Blob([await collect()], { type: 'text/plain' })), download: 'genesis-report.txt' }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); } }, 'Save report'),
          installer ? h('button', { class: 'chip on', 'data-act': 'install', onclick: async () => { const p = installer; installer = null; p.prompt(); try { await p.userChoice; } catch (_) { /* dismissed */ } draw(); } }, 'Install app') : ''));
    };
    draw(); return box;
  };
})(typeof window !== 'undefined' ? window : globalThis);
