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

const post = (kind, i, w, h, o) => { const n = `stallions/${kind}-${String(i + 1).padStart(2, '0')}`; return art(n, w, h, { file: `${n}.webp`, hi: `${n}-hi.webp`, ...o }); };
const garment = (id, name) => ({ id, name, shape: SHAPES[id], file: `junior-crime/${id}.webp`, hi: `junior-crime/${id}-hi.webp`, model: null });

const done = (path, width, height, extra = {}) => art(path, width, height, { file: path, ...extra });

export const MANIFEST = {
  handbook: { title: 'WEDGE', spread: true, cover: done('handbook/00.webp', 1100, 1500), pages: Array.from({ length: 7 }, (_, i) => done(`handbook/0${i + 1}.webp`, 1100, 1500)) },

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
    // No photograph of the back exists for zip-hoodie, camo-hoodie, leopard-hoodie and tribal-sweats; theirs is the same cloth without prints.
    garments: [
      garment('zip-hoodie', 'Junior Crime zip hoodie'), garment('jeans', 'Washed wide-leg jeans'), garment('bomber', 'Panelled bomber jacket'),
      garment('camo-knit', 'Camouflage knit'), garment('leopard-hoodie', 'Leopard zip hoodie'), garment('charcoal-hoodie', 'Charcoal panelled hoodie'), garment('tribal-sweats', 'Black sweatpants, red tribal print'), garment('camo-hoodie', 'Black and camouflage hoodie'),
    ],
    speed: 1.25, // metres per second along the rail
    logo: done('junior-crime/logo.webp', 1400, 129), posters: [done('junior-crime/poster-01.webp', 1046, 1500), done('junior-crime/poster-02.webp', 1163, 1500)],
  },

  takTukKare: {
    // Pages in reading order. spread: true shows two pages side by side, false one at a time.
    book: { title: 'Tak! Tuk! Kare', spread: true, cover: done('tak-tuk-kare/01.webp', 1400, 1400), pages: Array.from({ length: 27 }, (_, i) => done(`tak-tuk-kare/${String(i + 2).padStart(2, '0')}.webp`, 1400, 1400)) },
    characters: { square: null, circle: null, triangle: null }, // .glb files that replace the three floating forms
  },

  ihmal: {
    poster: done('ihmal/poster.webp', 1132, 1600, { hi: 'ihmal/poster-hi.webp' }),
    brochure: done('ihmal/brochure.webp', 2054, 2048), // one square sheet, sixteen pages; folded in regions/Tilt.js
  },

  typography: {
    // Letterforms: src/content/shapes/queso.js, taken from the QUESO font. Lower case, figures and the full sheet are shown as printed.
    letters: 'ABCÇDEFGĞHIİJKLMNOÖPQRSŞTUÜVWXYZ',
    sheets: { upper: done('typography/upper.webp', 3508, 1340), lower: done('typography/lower.webp', 3508, 992), signs: done('typography/signs.webp', 3508, 1092) },
    outlines: Array.from({ length: 4 }, (_, i) => done(`typography/outline-0${i + 1}.webp`, 900, 900)),
  },

  ciciBebe: {
    // Proportions measured on the open carton; one image per face, cut from it unchanged. Raised dots: src/content/shapes/braille.js
    pack: { width: 0.1907, height: 0.25, depth: 0.1239, faces: { front: done('cici-bebe/front.webp', 1308, 1724), back: done('cici-bebe/back.webp', 1312, 1724), left: done('cici-bebe/left.webp', 844, 1724), right: done('cici-bebe/right.webp', 860, 1724), top: done('cici-bebe/top.webp', 1312, 852), bottom: done('cici-bebe/bottom.webp', 654, 424) }, model: null },
  },
};
