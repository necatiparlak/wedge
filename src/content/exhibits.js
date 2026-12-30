// Portfolio content map. The key is the slot id built into the world.
// To place a work: put the file in assets/exhibits/ and set `src` (and optionally `title`).
//   'arena-01': { src: 'assets/exhibits/stallions-jersey.webp', title: 'Yıldız Stallions' }
// fit: 'contain' keeps the whole image (default), 'cover' fills the frame.
// A slot with src: null stays a blank panel and offers no interaction.
const empty = { src: null, title: '', fit: 'contain' };
const slots = (prefix, n) => Object.fromEntries(Array.from({ length: n }, (_, i) => [`${prefix}-0${i + 1}`, { ...empty }]));

export const EXHIBITS = {
  ...slots('arena', 4), //  Yıldız Stallions: 01-02 wall panels, 03-04 pedestals
  ...slots('block', 5), //  Junior Crime: 01-02 large walls, 03-04 floor plinths, 05 tall end wall
  ...slots('cubes', 4), //  Tak! Tuk! Kare: 01-02 pavilion, 03-04 pages of the open book
  ...slots('tilt', 3), //   İhmal: 01-03 inside the sunken building
  ...slots('type', 3), //   Typography: 01-03 press hall
  ...slots('soft', 7), //   Cici Bebe: 01-05 main dome, 06-07 side domes
};
