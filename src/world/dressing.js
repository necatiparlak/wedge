// Themed detail on the bridges. Decoration only: it never adds colliders and keeps the walkway open.
import { dressArenaBridge } from '../regions/Arena.js';
import { dressBlockBridge } from '../regions/Block.js';
import { dressCubesBridge } from '../regions/Cubes.js';
import { dressTiltBridge } from '../regions/Tilt.js';
import { dressFoundryBridge } from '../regions/Foundry.js';
import { dressSoftBridge } from '../regions/Soft.js';

export function dressBridges(b, frames, ctx) {
  const on = (key, fn) => { const f = frames[key]; b.within(f.m, () => fn(b, f, ctx)); };
  on('arena', dressArenaBridge); on('block', dressBlockBridge); on('cubes', dressCubesBridge); on('cubes-tilt', dressTiltBridge); on('foundry', (q, f, c) => dressFoundryBridge(q, f, c, (z) => z)); on('tilt-foundry', (q, f, c) => dressFoundryBridge(q, f, c, (z) => f.L - z));
  on('soft', (q, f) => dressSoftBridge(q, f, (z) => z)); on('foundry-soft', (q, f) => dressSoftBridge(q, f, (z) => f.L - z));
}
