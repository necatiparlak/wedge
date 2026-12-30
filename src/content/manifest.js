// Portfolio manifest. This is the only file to edit when real work arrives.
//
//   file         path under assets/exhibits/, or null while the piece is missing
//   width/height pixel size of the original; keeps the aspect ratio while loading
//   title/note   shown when the piece is examined
//   model        optional .glb that replaces the built-in stand-in object
//
// While `file` is null the world shows a surface clearly marked PLACEHOLDER.
const art = (path, width, height, extra = {}) => ({ path, file: null, width, height, title: '', note: '', ...extra });
const list = (n, dir, w, h, ext = 'webp') => Array.from({ length: n }, (_, i) => art(`${dir}/${String(i + 1).padStart(2, '0')}.${ext}`, w, h));

export const MANIFEST = {
  stallions: {
    primary: { height: 14, y: 28, radius: 40, spread: 0.36, items: list(3, 'stallions/primary', 1080, 1350) },
    // Orbit around the exact centre of the Arena island. speed is in radians per second.
    carousel: { radius: 27, y: 17.6, height: 3.8, speed: 0.045, items: list(8, 'stallions/carousel', 1080, 1350) },
  },

  juniorCrime: {
    // type: tee | hoodie | longsleeve | trousers. front/back are print files with a transparent ground.
    garments: [
      { type: 'tee', name: 'Garment 01', color: '#1b1c1f', front: null, back: null, model: null },
      { type: 'hoodie', name: 'Garment 02', color: '#d8d4cb', front: null, back: null, model: null },
      { type: 'longsleeve', name: 'Garment 03', color: '#7d1717', front: null, back: null, model: null },
      { type: 'trousers', name: 'Garment 04', color: '#34373d', front: null, back: null, model: null },
      { type: 'tee', name: 'Garment 05', color: '#c4bfb4', front: null, back: null, model: null },
      { type: 'hoodie', name: 'Garment 06', color: '#24262b', front: null, back: null, model: null },
      { type: 'longsleeve', name: 'Garment 07', color: '#b9b3a6', front: null, back: null, model: null },
      { type: 'trousers', name: 'Garment 08', color: '#8d8674', front: null, back: null, model: null },
    ],
    speed: 1.25, // metres per second along the rail
  },

  takTukKare: {
    // Pages in reading order. spread: true shows two pages side by side, false one at a time.
    book: { title: 'Tak! Tuk! Kare', spread: true, cover: art('tak-tuk-kare/cover.webp', 1600, 1600), pages: list(8, 'tak-tuk-kare/page', 1600, 1600) },
    characters: { square: null, circle: null, triangle: null }, // .glb files that replace the three floating forms
  },

  ihmal: {
    poster: art('ihmal/poster.webp', 2480, 3508),
    brochure: { panels: list(6, 'ihmal/brochure', 1000, 2100), back: list(6, 'ihmal/brochure-back', 1000, 2100) },
  },

  typography: {
    // font: a .woff2/.otf of the alphabet. glyphs: { A: 'typography/A.svg' } overrides single letters.
    font: null, fontName: 'WedgeAlphabet', glyphs: {}, letters: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ',
    sketches: list(4, 'typography/sketch', 1400, 1000), applied: list(3, 'typography/applied', 1400, 1800),
  },

  ciciBebe: {
    // Real size of the carton in metres and one image per face, taken unchanged from the packaging artwork.
    pack: { width: 0.19, height: 0.25, depth: 0.06, faces: { front: null, back: null, left: null, right: null, top: null, bottom: null }, model: null },
    // Braille cells on the front: dots per cell (1-6), placed from the original artwork later.
    braille: { x: -0.06, y: -0.085, size: 0.0024, cells: [], caption: '' },
  },
};
