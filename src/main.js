// WEDGE 2.2 entry point: boot, services, loop, menu. Behaviour lives in src/regions and src/interact.
import * as THREE from 'three';
import { loadTextures } from './world/materials.js';
import { createWorld } from './world/World.js';
import { CollisionWorld } from './core/Collision.js';
import { Player } from './core/Player.js';
import { InputHub, DesktopInput } from './core/Input.js';
import { TouchInput, isTouch } from './core/Touch.js';
import { XRInput } from './core/XR.js';
import { Timeline } from './core/Timeline.js';
import { Post } from './core/Post.js';
import { Audio } from './core/Audio.js';
import { Interaction } from './interact/Interaction.js';
import { Progress } from './interact/Progress.js';
import { Activities } from './interact/Activities.js';
import { Inspector } from './interact/Inspector.js';
import { Content } from './interact/Content.js';
import { Guide } from './interact/Guide.js';
import { createRegions } from './regions/index.js';
import { mountExhibits, offerExhibit } from './interact/Exhibits.js';
import { Entrance } from './regions/Entrance.js';
import { Hud } from './ui/Hud.js';
import { Minimap } from './ui/Minimap.js';
import { LEVELS, Pace, below, guess, store } from './core/Quality.js';
import { Far } from './world/Far.js';
import { Trip, lastTrip, wasCut, forget, countLoss } from './core/Trip.js';
import { shadowTarget } from './world/atmosphere.js';

const $ = (s) => document.querySelector(s), params = new URLSearchParams(location.search), DEBUG = params.has('debug'), STILL_PAGE = DEBUG && params.has('still');

async function boot() {
  const canvas = $('#view'), phone = isTouch(), vr = await XRInput.supported();
  const step = (t, p) => { $('#step').textContent = t; if (p !== undefined) $('#bar').style.setProperty('--p', `${Math.round(p * 100)}%`); };

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: vr, powerPreference: 'high-performance', alpha: false });
  renderer.toneMapping = THREE.NoToneMapping; renderer.outputColorSpace = THREE.LinearSRGBColorSpace; // Post does both
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.info.autoReset = false;
  // Detail: the visitor's own choice, or a first guess that the frame rate may lower
  const wish = params.get('q') ?? store.get('quality', 'auto'), auto = !LEVELS[wish]; let level = auto ? store.get('auto', null) : wish; if (!LEVELS[level]) level = guess(renderer, phone); if (!DEBUG && wasCut() && auto) { level = below(level); store.set('auto', level); }
  const quality = { ...LEVELS[level], shadow: Math.min(LEVELS[level].shadow, renderer.capabilities.maxTextureSize) };

  renderer.debug.checkShaderErrors = DEBUG; // asking for errors would wait for every shader in turn

  // Losing the graphics must not lose the visit: keep the place, ask for less, and come back by itself.
  let trip = null, lost = false; canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault(); if (lost) return; lost = true; renderer.setAnimationLoop(null); trip?.sleep(); if (STILL_PAGE) { console.error('WebGL context lost'); return; } store.set('auto', below(level)); if (!auto && level !== 'low') store.set('quality', 'auto');
    const again = countLoss() > 3; $('#lost').hidden = false; if (document.pointerLockElement) document.exitPointerLock(); if (again) { $('#lost p').textContent = 'This device ran out of graphics memory. Close other tabs or programs, then continue. Your place is kept.'; $('#back').hidden = false; $('#back').addEventListener('click', () => location.reload()); } else setTimeout(() => location.reload(), 1400);
  });

  const tex = await loadTextures(renderer, quality.lite, (p) => step('Loading materials', p * 0.4));
  let sp = 0.4; const world = await createWorld(renderer, tex, quality, (t) => step(t, (sp += 0.06)));
  const camera = new THREE.PerspectiveCamera(70, 1, 0.08, 5200), rig = new THREE.Group(); rig.name = 'Rig'; rig.add(camera); world.scene.add(rig);
  const col = new CollisionWorld(Object.values(world.builders).flatMap((b) => [b.col, ...b.groups.values()]));
  for (const b of Object.values(world.builders)) { b.col = null; b.groups = null; b.parts = null; }

  const th = world.layout.byId.threshold, player = new Player(col, new THREE.Vector3(th.x, th.y + 0.12, th.z + 13.2), 0);
  const post = new Post(renderer, quality), hud = new Hud(world.layout.REGIONS), audio = new Audio(), tl = new Timeline(), content = new Content(renderer, world.mats, quality);
  const interaction = new Interaction(col), progress = new Progress(world.layout.REGIONS), activities = new Activities(hud), inspector = new Inspector({ scene: world.scene, activities, col, audio, focus: (v, exact) => { post.focusTo = v; if (v) post.mOut.uniforms.uTrue.value = exact; } }); inspector.xr = () => renderer.xr.isPresenting; inspector.hires = (o) => content.sharpen(o);
  player.onStep = (run) => audio.step(run); player.onLand = (a) => audio.step(true, 1 + a); player.onRespawn = () => hud.blink();

  let mode = 'intro', time = 0, region = null, island = null, w = 0, h = 0; const eye = new THREE.Vector3();
  const pace = new Pace({ onScale: () => resize(), onFloor: () => { if (auto && level !== 'low') lower(below(level)); } });
  const resize = () => {
    if (renderer.xr.isPresenting) return; w = innerWidth; h = innerHeight; const pr = Math.min(devicePixelRatio, quality.dpr, Math.sqrt(quality.pixels / (w * h))) * pace.scale; renderer.setPixelRatio(pr); renderer.setSize(w, h, false); post.setSize(Math.max(2, Math.floor(w * pr)), Math.max(2, Math.floor(h * pr)));
    camera.aspect = w / h; camera.fov = w / h < 1 ? 82 : 70; camera.updateProjectionMatrix();
  };
  addEventListener('resize', resize); resize();
  /** Steps down while running: smoothing, contact shade and shadow size at once, the rest on the next visit. */
  const lower = (name) => { level = name; const { msaa, ao, shadow, dpr, pixels } = LEVELS[name]; Object.assign(quality, { msaa, ao, dpr, pixels }); store.set('auto', name); post.setDetail(); if (shadow < quality.shadow) { quality.shadow = shadow; shadowTarget(world.sun, shadow); } resize(); };

  const setMode = (m) => { if (m !== 'play') activities.end('cancelled'); mode = m; hub.enabled = m === 'play'; hub.clear(); pace.reset(); hud.show(m === 'play'); $('#menu').classList.toggle('off', m === 'play'); if (m === 'pause') { $('#menu').classList.remove('intro'); $('#enter').textContent = 'Resume'; } audio.suspend(m === 'pause'); $('#touch').hidden = !(m === 'play' && hub.mode === 'touch'); };
  const here = () => regions.at(region);
  const onAction = (a) => {
    hud.setMode(hub.mode); if (a === 'reset') { activities.end('cancelled'); player.respawn(true); return; }
    if (activities.action(a)) return; if (a === 'cancel') { setMode('pause'); desktop.unlock(); return; }
    if ((a === 'use' || a === 'primary') && interaction.trigger()) return; here()?.action(a);
  };
  const hub = new InputHub({ onLook: (x, y) => { if (mode === 'play' && !activities.look(x, y)) player.look(x, y); }, onZoom: (d) => activities.zoom(d), onAction });
  // Esc releases a locked pointer before the page sees the key. If something is open it closes that, otherwise it pauses.
  let edgeTold = false; const desktop = hub.add(new DesktopInput(canvas, { onLockChange: (locked) => { if (locked || mode !== 'play') return; if (activities.current) { activities.end('cancelled'); desktop.resume(); } else setMode('pause'); }, busy: () => !!activities.current, onEdge: () => { if (!edgeTold) { edgeTold = true; hud.notice('Click to keep looking around', 3500); } } })); hud.onAction = onAction;
  const pause = () => { if (activities.current) activities.end('cancelled'); else setMode('pause'); };
  // A tap turns pages where there are pages, takes the offered interaction, or counts as the primary button.
  const onTap = (x) => { const a = activities.current, list = a && (typeof a.actions === 'function' ? a.actions() : a.actions); if (list?.some((q) => q.key === 'next' || q.key === 'prev')) { onAction(x > 0.5 ? 'next' : 'prev'); return; } onAction('primary'); };
  const touch = hub.add(new TouchInput(canvas, { onTap, onPause: pause, freeLook: () => !!activities.locksMove })); if (phone) { hub.mode = 'touch'; hud.setMode('touch'); document.body.dataset.input = 'touch'; }

  const ctx = { THREE, renderer, scene: world.scene, world, camera, rig, player, col, post, hud, audio, tl, content, signs: world.signs, interaction, progress, activities, inspector, input: hub, quality, bridges: world.frames, sun: world.sun, gotoMenu: () => setMode('pause') };
  const regions = createRegions(ctx), guide = new Guide({ ...ctx, regions }), map = new Minimap({ progress, player, guide, world, low: level === 'low' }); ctx.regions = regions; ctx.guide = guide; ctx.map = map; regions.add(new Entrance(ctx)); mountExhibits(world, content, (slot) => offerExhibit(ctx, slot)); world.signs.trim();
  const HOME = { stallions: 'arena', 'junior-crime': 'block', 'tak-tuk-kare': 'cubes', ihmal: 'tilt', typography: 'foundry', 'cici-bebe': 'soft', handbook: 'threshold', type: 'foundry' }; content.rank = (f) => { const [a, b] = f.split('/'), id = a === 'info' ? HOME[b.split('-')[0]] ?? b.split('-')[0] : HOME[a], i = world.layout.byId[id]; return i ? Math.hypot(player.p.x - i.x, player.p.z - i.z) - i.r - (id === guide.goal() ? 90 : 0) : 0; };
  const xr = vr || DEBUG ? hub.add(new XRInput({ renderer, scene: world.scene, camera, rig, player, hud, activities, onPresent: (on) => { if (on) { audio.start(); setMode('play'); } else { setMode('pause'); resize(); } } })) : null;
  if (xr) xr.focused = () => interaction.focus; if (vr) { const v = $('#vr'); v.hidden = false; v.addEventListener('click', () => xr.enter().catch((e) => { console.warn(e); hud.notice('The headset did not start.'); })); }
  progress.listen('region', (id) => { world.state.active.add(id); audio.awaken(world.layout.byId[id].index); hud.progress(progress.done); if (resuming) return; trip?.save(); if (!progress.complete) hud.notice('A ring finds its place'); });
  progress.listen('complete', () => !resuming && hud.notice('All six rings are awake. Return to the Forum.', 9000));

  $('#enter').addEventListener('click', async () => { audio.start(); setMode('play'); trip?.begin(); canvas.focus(); if (hub.mode === 'touch') { document.documentElement.requestFullscreen?.({ navigationUI: 'hide' }).catch(() => {}); } else await desktop.lock(); if (region === null) region = ''; });
  $('#quality').value = auto ? 'auto' : level; $('#quality').options[0].textContent = `Auto (${level})`; $('#quality').addEventListener('change', (e) => { store.set('quality', e.target.value); store.set('auto', null); location.reload(); });
  $('#over').addEventListener('click', () => { if (trip) trip.on = false; forget(); location.reload(); }); addEventListener('keydown', (e) => { if (e.code === 'KeyM' && !e.repeat && mode === 'play') map.toggle(); });
  const sens = (v) => { hub.sens = 0.0021 * v; store.set('sens', v); }; $('#sens').value = store.get('sens', 1); sens(+$('#sens').value); $('#sens').addEventListener('input', (e) => sens(+e.target.value));
  $('#sound').addEventListener('change', (e) => audio.setMuted(!e.target.checked)); $('form').addEventListener('submit', (e) => e.preventDefault());

  const introCam = (t) => { const a = 0.42 + Math.sin(t * 0.03) * 0.5; camera.position.set(Math.sin(a) * 118, 25 + Math.sin(t * 0.05) * 6, Math.cos(a) * 118); camera.lookAt(-16, 21, 0); };
  const STILL = { x: 0, z: 0, run: false, jump: false };
  const inside = (id) => { const i = world.layout.byId[id] ?? regions.at(id)?.isl; return !i || Math.hypot(player.p.x - i.x, player.p.z - i.z) < i.r * 1.25; };

  /** Puts a kept visit back: the regions run through their own awakening, unseen, and end where they were. */
  let resuming = false; const resume = (t) => {
    resuming = true; const ids = t.done.filter((id) => world.layout.byId[id] && regions.at(id)), at = new THREE.Vector3(), S = world.state; for (const id of ids) { regions.at(id).useStone(); S.active.add(id); S.awake[id] = 1; }
    for (let k = 0; k < 220; k++) { tl.update(0.1); for (const id of ids) regions.at(id).update(k * 0.1, 0.1, true, at); } hud.regional(null); S.shadowFor = 0.2;
    if (t.finale && progress.startFinale()) { S.finale = 1; regions.finale.cue = 99; } progress.forest = !!t.forest; const [x, y, z] = t.p, g = col.ground(x, y + 1.2, z, 4); if (g) player.teleport(new THREE.Vector3(x, g.y + 0.06, z), t.yaw ?? 0); resuming = false;
  };

  let far = null; const tick = (dt) => {
    if (mode !== 'pause') time += dt;
    if (mode === 'play') {
      if (xr?.on) xr.before(dt); const intent = hub.intent(); player.update(dt, activities.locksMove ? STILL : intent); if (xr?.on) xr.after(dt); else { player.applyTo(camera); camera.updateMatrixWorld(); } camera.getWorldPosition(eye);
      const on = world.layout.ISLANDS.find((i) => Math.hypot(player.p.x - i.x, player.p.z - i.z) < i.r * 0.95 && Math.abs(player.p.y - i.y) < 40), spot = regions.locate(player.p) ?? on?.id ?? null; island = spot;
      if (spot && spot !== region) { const was = regions.at(region); was?.leave(); region = spot; const r = regions.at(spot), i = world.layout.byId[spot]; r?.enter(); audio.bed(spot); if (i && spot !== 'threshold') hud.place(i.name, i.line); }
      activities.update(dt, inside); inspector.update(dt); tl.update(dt); regions.update(time, dt, player.p); guide.update(time, dt, player.p, island); map.update(time, dt, activities.locksMove); trip?.update(dt); content.stream(dt);
      hud.target(activities.current ? null : interaction.update(xr?.on ? xr.pointer() : camera), camera, w, h); audio.life(dt);
      audio.update(player.p.length(), progress.count / 6, player.p.y);
    } else if (mode === 'intro') { introCam(time); eye.copy(camera.position); regions.update(time, dt, eye); }
    if (mode !== 'pause') { world.update(time, dt, eye); far?.update(eye); }
  };
  const draw = () => { renderer.info.reset(); if (renderer.xr.isPresenting) renderer.render(world.scene, camera); else post.render(world.scene, camera, time); };

  /**
   * Shaders are the heaviest part of starting: compiled in one go they can hold a graphics process for so long that the browser
   * gives up on it. Here they go out a few at a time and compile beside the page, which stays alive meanwhile.
   */
  const compile = async (report) => {
    const jobs = new Map(); world.scene.traverse((o) => { if (!(o.isMesh || o.isPoints)) return; for (const m of [].concat(o.material)) { const g = o.geometry.attributes, k = [m.uuid, !!o.isInstancedMesh, !!o.instanceColor, o.receiveShadow, !!g.uv, !!g.color, !!g.tangent, g.color?.itemSize].join(); if (!jobs.has(k)) jobs.set(k, o); } });
    const list = [...jobs.values()], { programs } = renderer.info, bare = (o) => { const kids = o.children; o.children = []; try { renderer.compile(o, camera, world.scene); } finally { o.children = kids; } }; renderer.setRenderTarget(post.main); let seen = programs.length, i = 0;
    while (i < list.length && !lost) { while (i < list.length && programs.length - seen < 5) bare(list[i++]); const wait = programs.slice(seen); seen = programs.length; for (let t = 0; !lost && t < 4000 && wait.some((p) => !p.isReady()); t++) await new Promise((r) => setTimeout(r, 8)); report(i / list.length); await new Promise((r) => setTimeout(r, 0)); }
    renderer.setRenderTarget(null);
  };
  /** Draws everything once behind the loading screen, hidden parts included, so no shader or texture is prepared mid-walk. */
  const warm = () => {
    const undo = [], lit = (o) => { for (let p = o; p; p = p.parent) if (!p.visible) return false; return true; }, dark = []; world.scene.traverse((o) => { if (o.isLight && !lit(o)) dark.push(o); });
    const put = (o, k, v) => { if (o[k] !== v) { const was = o[k]; undo.push(() => { o[k] = was; }); o[k] = v; } };
    world.scene.traverse((o) => { if (o.isLight) return; put(o, 'visible', true); put(o, 'frustumCulled', false); }); for (const l of dark) put(l, 'visible', false);
    try { draw(); } finally { while (undo.length) undo.pop()(); world.sun.shadow.needsUpdate = true; }
  };
  /** The graphics card has the shapes now; the copies of everything that never moves can go. */
  const release = () => world.statics.traverse((o) => { const g = o.geometry; if (!g || g.userData.kept || g.type !== 'BufferGeometry') return; if (!g.boundingBox) g.computeBoundingBox(); if (!g.boundingSphere) g.computeBoundingSphere(); for (const a of [...Object.values(g.attributes), g.index]) if (a && !a.isInstancedBufferAttribute && !a.isInterleavedBufferAttribute) a.array = null; });
  let last = performance.now(); const perf = { get ms() { return pace.ms; }, get scale() { return pace.scale; }, get level() { return level; } }; document.addEventListener('visibilitychange', () => { pace.reset(); hub.clear(); });
  const loop = (now) => {
    const raw = (now - last) / 1000; last = now; if (document.hidden && !renderer.xr.isPresenting) return; const dt = Math.min(raw, 0.1); tick(dt); draw();
    if (mode !== 'pause' && !renderer.xr.isPresenting && (!DEBUG || params.has('pace'))) pace.frame(raw);
  };

  step('Compiling light', 0.7); await new Promise((r) => setTimeout(r, 30)); introCam(0); tick(0); await compile((k) => step('Compiling light', 0.7 + 0.28 * k)); if (lost) return; performance.mark('compiled'); warm(); draw(); release(); far = new Far(world.scene, world.sun, quality.tiny); performance.mark('warm'); if (lost) return;
  if (!DEBUG || params.has('trip')) { const t = lastTrip(); trip = new Trip({ progress, player, place: () => region }); if (t) { try { resume(t); $('#enter').textContent = 'Continue'; $('#over').hidden = false; } catch (e) { console.warn(e); forget(); } } }
  guide.ask(); guide.think(); draw(); content.start();
  $('#menu').classList.remove('loading'); $('#load').hidden = true; $('#panel').hidden = false; $('#enter').focus({ preventScroll: true });
  if (!DEBUG || !params.has('still')) renderer.setAnimationLoop(loop);
  if (DEBUG) window.WEDGE = { ...ctx, guide, perf, pace, trip, lower, resume, setMode, tick, draw, onAction, desktop, touch, xr, get mode() { return mode; }, get region() { return region; } };
}

boot().catch((e) => { console.error(e); $('#menu').classList.remove('loading'); $('#load').hidden = true; const f = $('#fail'); f.hidden = false; f.textContent = /WebGL/i.test(e.message) ? 'This browser could not start WebGL 2. Turn on hardware acceleration or try a current version of Chrome, Edge or Firefox.' : `WEDGE could not start: ${e.message}`; });
