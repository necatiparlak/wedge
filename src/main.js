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
import { mountExhibits, offerExhibits } from './interact/Exhibits.js';
import { Entrance } from './regions/Entrance.js';
import { Hud } from './ui/Hud.js';

const QUALITY = {
  high: { msaa: 4, ao: true, shadow: 8192, grass: 1, dpr: 1.5 },
  medium: { msaa: 2, ao: true, shadow: 4096, grass: 0.55, dpr: 1 },
  low: { msaa: 0, ao: false, shadow: 2048, grass: 0.2, dpr: 0.8 },
};
const $ = (s) => document.querySelector(s), params = new URLSearchParams(location.search), DEBUG = params.has('debug');
const store = { get: (k, d) => { try { return localStorage.getItem(`wedge.${k}`) ?? d; } catch { return d; } }, set: (k, v) => { try { localStorage.setItem(`wedge.${k}`, v); } catch { /* private mode */ } } };

async function boot() {
  const canvas = $('#view'), phone = isTouch(), vr = await XRInput.supported(), qName = params.get('q') ?? store.get('quality', phone ? 'low' : 'high'), q = QUALITY[qName] ?? QUALITY.high;
  const step = (t, p) => { $('#step').textContent = t; if (p !== undefined) $('#bar').style.setProperty('--p', `${Math.round(p * 100)}%`); };

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: vr, powerPreference: 'high-performance', alpha: false });
  renderer.toneMapping = THREE.NoToneMapping; renderer.outputColorSpace = THREE.LinearSRGBColorSpace; // Post does both
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.info.autoReset = false;
  const quality = { ...q, shadow: Math.min(q.shadow, renderer.capabilities.maxTextureSize) };

  const tex = await loadTextures(renderer, (p) => step('Loading materials', p * 0.6));
  let sp = 0.6; const world = await createWorld(renderer, tex, quality, (t) => step(t, (sp += 0.08)));
  await mountExhibits(world);
  const camera = new THREE.PerspectiveCamera(70, 1, 0.08, 5200), rig = new THREE.Group(); rig.name = 'Rig'; rig.add(camera); world.scene.add(rig);
  const col = new CollisionWorld(Object.values(world.builders).flatMap((b) => [b.col, ...b.groups.values()]));
  for (const b of Object.values(world.builders)) { b.col = null; b.groups = null; b.parts = null; }

  const th = world.layout.byId.threshold, player = new Player(col, new THREE.Vector3(th.x, th.y + 0.12, th.z + 13.2), 0);
  const post = new Post(renderer, quality), hud = new Hud(world.layout.REGIONS), audio = new Audio(), tl = new Timeline(), content = new Content(renderer, world.mats);
  const interaction = new Interaction(col), progress = new Progress(world.layout.REGIONS), activities = new Activities(hud), inspector = new Inspector({ scene: world.scene, activities, col, audio, focus: (v, exact) => { post.focusTo = v; if (v) post.mOut.uniforms.uTrue.value = exact; } }); inspector.xr = () => renderer.xr.isPresenting;
  player.onStep = (run) => audio.step(run); player.onLand = (a) => audio.step(true, 1 + a); player.onRespawn = () => hud.blink();

  let mode = 'intro', scale = 1, time = 0, region = null, island = null, w = 0, h = 0; const eye = new THREE.Vector3();
  const resize = () => {
    if (renderer.xr.isPresenting) return; w = innerWidth; h = innerHeight; const pr = Math.min(devicePixelRatio, q.dpr) * scale; renderer.setPixelRatio(pr); renderer.setSize(w, h, false); post.setSize(Math.max(2, Math.floor(w * pr)), Math.max(2, Math.floor(h * pr)));
    camera.aspect = w / h; camera.fov = w / h < 1 ? 82 : 70; camera.updateProjectionMatrix();
  };
  addEventListener('resize', resize); resize();

  const setMode = (m) => { if (m !== 'play') activities.end('cancelled'); mode = m; hub.enabled = m === 'play'; hub.clear(); hud.show(m === 'play'); $('#menu').classList.toggle('off', m === 'play'); if (m === 'pause') { $('#menu').classList.remove('intro'); $('#enter').textContent = 'Resume'; } audio.suspend(m === 'pause'); $('#touch').hidden = !(m === 'play' && hub.mode === 'touch'); };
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
  const regions = createRegions(ctx), guide = new Guide(ctx); ctx.regions = regions; ctx.guide = guide; regions.add(new Entrance(ctx)); offerExhibits(ctx);
  const xr = vr || DEBUG ? hub.add(new XRInput({ renderer, scene: world.scene, camera, rig, player, hud, activities, onPresent: (on) => { if (on) { audio.start(); setMode('play'); } else { setMode('pause'); resize(); } } })) : null;
  if (xr) xr.focused = () => interaction.focus; if (vr) { const v = $('#vr'); v.hidden = false; v.addEventListener('click', () => xr.enter().catch((e) => { console.warn(e); hud.notice('The headset did not start.'); })); }
  progress.listen('region', (id) => { world.state.active.add(id); audio.awaken(world.layout.byId[id].index); hud.progress(progress.done); if (!progress.complete) hud.notice('A ring finds its place'); });
  progress.listen('complete', () => hud.notice('All six rings are awake. Return to the Forum.', 9000));

  $('#enter').addEventListener('click', async () => { audio.start(); setMode('play'); canvas.focus(); if (hub.mode === 'touch') { document.documentElement.requestFullscreen?.({ navigationUI: 'hide' }).catch(() => {}); } else await desktop.lock(); if (region === null) region = ''; });
  $('#quality').value = qName in QUALITY ? qName : 'high'; $('#quality').addEventListener('change', (e) => { store.set('quality', e.target.value); location.reload(); });
  const sens = (v) => { hub.sens = 0.0021 * v; store.set('sens', v); }; $('#sens').value = store.get('sens', 1); sens(+$('#sens').value); $('#sens').addEventListener('input', (e) => sens(+e.target.value));
  $('#sound').addEventListener('change', (e) => audio.setMuted(!e.target.checked)); $('form').addEventListener('submit', (e) => e.preventDefault());

  const introCam = (t) => { const a = 0.42 + Math.sin(t * 0.03) * 0.5; camera.position.set(Math.sin(a) * 118, 25 + Math.sin(t * 0.05) * 6, Math.cos(a) * 118); camera.lookAt(-16, 21, 0); };
  const STILL = { x: 0, z: 0, run: false, jump: false };
  const inside = (id) => { const i = world.layout.byId[id] ?? regions.at(id)?.isl; return !i || Math.hypot(player.p.x - i.x, player.p.z - i.z) < i.r * 1.25; };

  const tick = (dt) => {
    if (mode !== 'pause') time += dt;
    if (mode === 'play') {
      if (xr?.on) xr.before(dt); const intent = hub.intent(); player.update(dt, activities.locksMove ? STILL : intent); if (xr?.on) xr.after(dt); else { player.applyTo(camera); camera.updateMatrixWorld(); } camera.getWorldPosition(eye);
      const on = world.layout.ISLANDS.find((i) => Math.hypot(player.p.x - i.x, player.p.z - i.z) < i.r * 0.95 && Math.abs(player.p.y - i.y) < 40), spot = regions.locate(player.p) ?? on?.id ?? null; island = spot;
      if (spot && spot !== region) { const was = regions.at(region); was?.leave(); region = spot; const r = regions.at(spot), i = world.layout.byId[spot]; r?.enter(); audio.bed(spot); if (i && spot !== 'threshold') hud.place(i.name, i.line); }
      activities.update(dt, inside); inspector.update(dt); tl.update(dt); regions.update(time, dt, player.p); guide.update(time, dt, player.p, island);
      hud.target(activities.current ? null : interaction.update(xr?.on ? xr.pointer() : camera), camera, w, h); audio.life(dt);
      audio.update(player.p.length(), progress.count / 6, player.p.y);
    } else if (mode === 'intro') { introCam(time); eye.copy(camera.position); regions.update(time, dt, eye); }
    if (mode !== 'pause') world.update(time, dt, eye);
  };
  const draw = () => { renderer.info.reset(); if (renderer.xr.isPresenting) renderer.render(world.scene, camera); else post.render(world.scene, camera, time); };

  /** Draws everything once behind the loading screen, hidden parts included, so no shader or texture is prepared mid-walk. */
  const warm = () => {
    const undo = [], lit = (o) => { for (let p = o; p; p = p.parent) if (!p.visible) return false; return true; }, dark = []; world.scene.traverse((o) => { if (o.isLight && !lit(o)) dark.push(o); });
    const put = (o, k, v) => { if (o[k] !== v) { const was = o[k]; undo.push(() => { o[k] = was; }); o[k] = v; } };
    world.scene.traverse((o) => { if (o.isLight) return; put(o, 'visible', true); put(o, 'frustumCulled', false); }); for (const l of dark) put(l, 'visible', false);
    try { draw(); } finally { while (undo.length) undo.pop()(); world.sun.shadow.needsUpdate = true; }
  };
  // Resolution follows the frame rate so weaker GPUs stay smooth. One slow spell is not enough: a resize costs a frame itself.
  let last = performance.now(), acc = 0, n = 0, slow = 0; const perf = { ms: 0, scale: 1 };
  const loop = (now) => {
    const raw = (now - last) / 1000; last = now; if (document.hidden && !renderer.xr.isPresenting) return; const dt = Math.min(raw, 0.1); tick(dt); draw();
    if (raw < 0.1) { acc += raw; n++; } if (n >= 90) { const ms = (acc / n) * 1000; acc = n = 0; perf.ms = ms; const old = scale; slow = ms > 22 ? slow + 1 : 0; if (slow > 1 && scale > 0.55) scale = Math.max(0.55, scale * 0.88); else if (ms < 12.5 && scale < 1) scale = Math.min(1, scale * 1.08); if (old !== scale && !DEBUG && !renderer.xr.isPresenting) resize(); perf.scale = scale; }
  };

  step('Compiling light', 0.97); await new Promise((r) => setTimeout(r, 30)); introCam(0); tick(0); warm(); draw();
  $('#menu').classList.remove('loading'); $('#load').hidden = true; $('#panel').hidden = false; $('#enter').focus({ preventScroll: true });
  if (!DEBUG || !params.has('still')) renderer.setAnimationLoop(loop);
  if (DEBUG) window.WEDGE = { ...ctx, guide, perf, setMode, tick, draw, onAction, desktop, touch, xr, get mode() { return mode; }, get region() { return region; } };
}

boot().catch((e) => { console.error(e); $('#menu').classList.remove('loading'); $('#load').hidden = true; const f = $('#fail'); f.hidden = false; f.textContent = /WebGL/i.test(e.message) ? 'This browser could not start WebGL 2. Turn on hardware acceleration or try a current version of Chrome, Edge or Firefox.' : `WEDGE could not start: ${e.message}`; });
