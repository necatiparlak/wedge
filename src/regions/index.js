// Region interaction manager: creates the controllers, wires each awakening stone, and runs whoever is close.
import { Region } from './Region.js';
import { Arena } from './Arena.js';
import { Block } from './Block.js';
import { Cubes } from './Cubes.js';
import { Tilt } from './Tilt.js';
import { Foundry } from './Foundry.js';
import { Soft } from './Soft.js';
import { Finale } from './Finale.js';

const TYPES = { arena: Arena, block: Block, cubes: Cubes, tilt: Tilt, foundry: Foundry, soft: Soft };

class Plain extends Region { label() { return `Awaken ${this.isl.name}`; } useStone() { this.state = 'done'; this.finish('stone'); } }

export function createRegions(ctx) {
  const { world, interaction, activities } = ctx, map = {};
  for (const r of world.layout.REGIONS) map[r.id] = new (TYPES[r.id] ?? Plain)(ctx, r.id, world.regions[r.id]);
  for (const a of world.anchors) { const c = map[a.region.id]; interaction.add({ id: `stone-${c.id}`, pos: a.pos, radius: 4.2, key: 'use', label: () => c.label(), hint: () => c.hint(), enabled: () => c.canUseStone && !activities.current && !!c.label(), action: () => c.useStone() }); }
  const all = Object.values(map), finale = new Finale(ctx);
  return {
    map, finale, at: (id) => map[id] ?? null, add(c) { map[c.id] = c; all.push(c); },
    /** Extra places outside the island list may claim a position. */
    locate(p) { for (const c of all) if (c.claims?.(p)) return c.id; return null; },
    update(t, dt, p) { finale.update(t, dt, p); for (const c of all) { c.near = Math.hypot(p.x - c.isl.x, p.z - c.isl.z) < c.isl.r + (c.reach ?? 75); c.update(t, dt, c.near, p); } },
  };
}
