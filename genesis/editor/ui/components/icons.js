// Original icon set: 24px grid, 1.75 stroke, round caps. Pure data, Node-testable.
export const ICONS = {
  back:'M15 5l-7 7 7 7', help:'M9 9a3 3 0 1 1 4 2.8c-.7.3-1 .9-1 1.7M12 17.5v.1', close:'M6 6l12 12M18 6L6 18', check:'M5 12l5 5 9-10',
  play:'M8 5l11 7-11 7z', pause:'M8 5v14M16 5v14', undo:'M9 6L4 11l5 5M4 11h10a5 5 0 0 1 0 10', redo:'M15 6l5 5-5 5M20 11H10a5 5 0 0 0 0 10',
  full:'M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5', keyframe:'M12 4l8 8-8 8-8-8z', reset:'M5 9a8 8 0 1 1-1 5M5 4v5h5',
  edit:'M4 20l4-1L19 8l-3-3L5 16z', audio:'M9 18V6l10-2v12M9 18a3 2 0 1 1-6 0 3 2 0 0 1 6 0M19 16a3 2 0 1 1-6 0 3 2 0 0 1 6 0',
  text:'M5 7V5h14v2M12 5v14M9 19h6', sticker:'M12 3a9 9 0 1 0 9 9l-9-9M12 3v6a3 3 0 0 0 3 3h6', overlay:'M4 4h11v11H4zM9 15v5h11V9h-5',
  effects:'M12 3l2 7 7 2-7 2-2 7-2-7-7-2 7-2z', filters:'M9 4a5 5 0 1 0 0 10A5 5 0 0 0 9 4M15 10a5 5 0 1 0 0 10 5 5 0 0 0 0-10',
  captions:'M3 6h18v12H3zM7 14h4M13 14h4', adjust:'M4 7h10M18 7h2M4 17h4M12 17h8M16 5v4M10 15v4', ratio:'M3 6h18v12H3zM7 10v4M17 10v4',
  background:'M4 5h16v14H4zM4 16l5-5 5 5 3-3 3 3', ai:'M12 4v16M4 12h16M7 7l10 10M17 7L7 17',
  split:'M12 3v18M8 8L4 12l4 4M16 8l4 4-4 4', speed:'M4 18a8 8 0 1 1 16 0M12 16l4-5', volume:'M4 10h4l5-4v12l-5-4H4zM16 9a4 4 0 0 1 0 6',
  animate:'M4 12h3M5 7h4M5 17h4M15 6a6 6 0 1 0 0 12 6 6 0 0 0 0-12', delete:'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13',
  cutout:'M9 8a3 3 0 1 0 6 0 3 3 0 0 0-6 0M5 20c0-8 14-8 14 0M3 3h3M18 3h3', mask:'M4 5h16v14H4zM12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8',
  crop:'M7 3v14h14M3 7h14v14', transform:'M12 3v18M3 12h18M9 6l3-3 3 3M9 18l3 3 3-3', replace:'M4 8h14l-4-4M20 16H6l4 4',
  duplicate:'M8 8h12v12H8zM16 8V4H4v12h4', freeze:'M12 3v18M4 7l16 10M20 7L4 17', reverse:'M11 6l-7 6 7 6zM20 6l-7 6 7 6z',
  fade:'M4 19L20 5v14z', mute:'M4 10h4l5-4v12l-5-4H4zM16 9l5 6M21 9l-5 6', solo:'M5 14v-2a7 7 0 0 1 14 0v2M5 14h3v6H5zM16 14h3v6h-3z',
  eye:'M3 12s3-6 9-6 9 6 9 6-3 6-9 6-9-6-9-6M12 10a2 2 0 1 0 0 4 2 2 0 0 0 0-4', lock:'M6 11h12v9H6zM9 11V8a3 3 0 0 1 6 0v3',
  plus:'M12 5v14M5 12h14', minus:'M5 12h14', more:'M5 12h.1M12 12h.1M19 12h.1', search:'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14M16 16l4 4',
  export:'M12 15V4M8 8l4-4 4 4M5 14v6h14v-6', import:'M12 4v11M8 11l4 4 4-4M5 14v6h14v-6', record:'M12 6a6 6 0 1 0 0 12 6 6 0 0 0 0-12',
  stabilise:'M7 8h10v8H7zM3 7v10M21 7v10', enhance:'M5 19L16 8M14 5l5 5M6 5v4M4 7h4', retouch:'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M8 14q4 4 8 0M9 9h.1M15 9h.1',
  voice:'M9 7a3 3 0 0 1 6 0v5a3 3 0 0 1-6 0zM6 11a6 6 0 0 0 12 0M12 17v4', denoise:'M3 12h3l2-6 3 12 2-9 2 3h6', beats:'M5 20v-6M10 20V4M15 20v-9M20 20V8',
  mix:'M6 4v16M12 4v16M18 4v16M4 9h4M10 15h4M16 7h4', track:'M12 4v4M12 16v4M4 12h4M16 12h4M12 10a2 2 0 1 0 0 4 2 2 0 0 0 0-4', readaloud:'M4 6h9M4 11h7M4 16h5M16 9a5 5 0 0 1 0 8',
  style:'M6 18L12 5l6 13M8.5 13h7', change:'M4 8h15l-3-3M20 16H5l3 3', settings:'M4 6h16M4 12h16M4 18h16M9 4v4M15 10v4M9 16v4', transition:'M4 6l8 6-8 6zM20 6l-8 6 8 6z', duration:'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16M12 8v4l3 2',
};
export const icon = (name, filled = false) => {
  if (!ICONS[name]) throw new Error('Unknown icon: ' + name);
  return `<svg viewBox="0 0 24 24" width="24" height="24" fill="${filled ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${ICONS[name]}"/></svg>`;
};
