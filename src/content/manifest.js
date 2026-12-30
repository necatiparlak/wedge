// Portfolio manifest. This is the only file to edit when real work arrives.
//
//   Originals go through tools/prepare_portfolio.py first.
//
//   file         path under assets/exhibits/, or null while the piece is missing
//   hi           optional large version, loaded only while the piece is examined
//   width/height pixel size of the original; keeps the aspect ratio while loading
//   title/note   shown when the piece is examined
//   model        optional .glb that replaces the built-in stand-in object
//
// While `file` is null the world shows a surface clearly marked PLACEHOLDER.
import { SHAPES } from './garment-shapes.js';

const art = (path, width, height, extra = {}) => ({ path, file: null, width, height, title: '', note: '', ...extra });
const list = (n, dir, w, h, ext = 'webp') => Array.from({ length: n }, (_, i) => art(`${dir}/${String(i + 1).padStart(2, '0')}.${ext}`, w, h));

const post = (kind, i, w, h, o) => { const n = `stallions/${kind}-${String(i + 1).padStart(2, '0')}`; return art(n, w, h, { file: `${n}.webp`, hi: `${n}-hi.webp`, ...o }); };
const garment = (id, name) => ({ id, name, shape: SHAPES[id], file: `junior-crime/${id}.webp`, hi: `junior-crime/${id}-hi.webp`, model: null });

export const MANIFEST = {
  stallions: {
    primary: { height: 14, y: 28, radius: 40, spread: 0.36, items: [[629, 781], [623, 776], [625, 772]].map(([w, h], i) => post('primary', i, w, h, { hi: null })) },
    // Orbit around the exact centre of the Arena island. speed is in radians per second.
    carousel: { radius: 27, y: 17.6, height: 3.8, speed: 0.045, items: [
      [3484, 4356, 'Pro League Final'], [1699, 2124, 'Bartu Memiş'], [2364, 2955, 'Game Day'], [3484, 4356, 'Defensive Player of the Year'], [1280, 1600, 'Game One'],
      [3008, 3761, 'University Final'], [1280, 1600, 'Earn Your Spot'], [3002, 3753, 'Win, 35 - 8'], [1699, 2124, 'Finalist'], [1290, 1590, 'Pro League, Here We Come'],
    ].map(([w, h, title], i) => post('post', i, w, h, { title }))  },
  },

  juniorCrime: {
    // Each garment is one texture (front left, back right) on a volume taken from its own silhouette.
    // No photograph of the back exists for zip-hoodie and camo-hoodie; theirs is plain cloth.
    garments: [
      garment('zip-hoodie', 'Junior Crime zip hoodie'), garment('jeans', 'Washed wide-leg jeans'), garment('bomber', 'Panelled bomber jacket'),
      garment('camo-knit', 'Camouflage knit'), garment('charcoal-hoodie', 'Charcoal panelled hoodie'), garment('camo-hoodie', 'Black and camouflage hoodie'),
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
