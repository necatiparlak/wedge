// Portfolio content map. The key is the slot id built into the world.
// To place a work: put the file in assets/exhibits/ and set `src` (and optionally `title`).
//   'arena-01': { src: 'assets/exhibits/stallions-jersey.webp', title: 'Yıldız Stallions' }
// fit: 'contain' keeps the whole image (default), 'cover' fills the frame.
// A slot with src: null stays a blank panel and offers no interaction.
const empty = { src: null, title: '', fit: 'contain' };
const DIR = 'assets/exhibits/', put = (file, label, o = {}) => ({ src: DIR + file, title: '', fit: 'contain', label, ...o });
const info = (island, a, b) => ({ [a]: put(`info/${island}-a.webp`, 'Read'), [b]: put(`info/${island}-b.webp`, 'Read') });
const slots = (prefix, n) => Object.fromEntries(Array.from({ length: n }, (_, i) => [`${prefix}-0${i + 1}`, { ...empty }]));

export const EXHIBITS = {
  ...slots('arena', 4), ...info('arena', 'arena-01', 'arena-02'), // 03-04 pedestals
  // Junior Crime: posters high on the vault walls, information at the head of the runway, 03-04 floor plinths
  ...slots('block', 8), ...info('block', 'block-07', 'block-08'), 'block-01': put('junior-crime/poster-03.webp', 'View poster', { radius: 8 }), 'block-02': put('junior-crime/poster-04.webp', 'View poster', { radius: 8 }), 'block-05': put('junior-crime/poster-01.webp', 'View poster', { radius: 8 }), 'block-06': put('junior-crime/poster-02.webp', 'View poster', { radius: 8 }),
  ...info('cubes', 'cubes-01', 'cubes-02'), 'cubes-03': put('tak-tuk-kare/10.webp', null, { glow: 0.24 }), 'cubes-04': put('tak-tuk-kare/11.webp', null, { glow: 0.24 }), // one spread across the open book
  // Ihmal: information on the end walls, the making of the brochure on the back wall
  ...info('tilt', 'tilt-01', 'tilt-03'), 'tilt-02': put('ihmal/brochure.webp', 'View the open sheet', { radius: 4.5 }), 'tilt-04': put('ihmal/fold-01.webp', 'View folding plan', { radius: 4.5 }), 'tilt-05': put('ihmal/fold-02.webp', 'View folding study', { radius: 4.5 }),
  ...info('type', 'type-01', 'type-03'), 'type-02': put('typography/sheet.webp', 'View the alphabet'),
  ...slots('soft', 7), ...info('soft', 'soft-info-a', 'soft-info-b'), 'soft-campaign-1': put('cici-bebe/campaign-01.webp', 'View campaign'), 'soft-campaign-2': put('cici-bebe/campaign-02.webp', 'View campaign'), 'soft-campaign-3': put('cici-bebe/campaign-03.webp', 'View campaign'),
};
