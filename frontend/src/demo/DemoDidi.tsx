// Demo Didi: one fullscreen transparent canvas that projects her into whichever element is marked
// [data-didi-slot]. Framing comes from the slot's data-span, yaw from data-yaw, rim strength from data-k.
// Numbers are the measured recipe in ../../../didi-3d-presentation.md (framing table, ACES rig, one-progress docking).
import { useEffect, useState } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { levels, speaking, type Levels } from '../didi/voice';
import { createFace, lerp, toward, type Mood, type Recipe } from '../didi/face';
import { applyLook } from '../didi/look';

export type Span = 'full' | 'knee' | 'waist' | 'head' | 'bust';
/** World span [bottom, top] in metres that fills the slot height, and the lens fov (study §3). */
const SPANS: Record<Span, [number, number, number]> = {
  full: [-0.032, 1.675, 20], knee: [0.5, 1.667, 18], waist: [0.9, 1.659, 18], head: [1.08, 1.651, 18], bust: [1.17, 1.635, 18],
};
const EYE = 1.42, DOCK_MS = 650;
const RELAX_DEG = 24;                // arms down toward the body (look.ts clamps it per frame so hands clear the kurta)
const FACE: Record<Mood, string> = { neutral: 'neutral', happy: 'happy', reassuring: 'reassure', thinking: 'think',
  concerned: 'concern', worried: 'worried', apologetic: 'sorry' };
const TALK: Record<Mood, string> = { neutral: 'talk_neutral', happy: 'talk_happy', reassuring: 'talk_reassure',
  thinking: 'think', concerned: 'talk_sad', worried: 'talk_sad', apologetic: 'talk_sad' };

/** Screens steer her through this object; the render loop reads it every frame. */
export const didi = { mood: 'neutral' as Mood, present: false, listening: false };

/** Dev-only hook (window.__didi) for repeatable screenshots and numbers: freeze a loop frame + expression, read
 * draw calls and frame intervals. Stripped from production builds by the import.meta.env.DEV guard. */
type Freeze = { loop: string; time: number; face: string; talking?: boolean };
type DebugHook = { freeze?: Freeze | null; calls?: number; tris?: number; frames?: number[]; model?: THREE.Object3D; look?: unknown; relax?: number; renderer?: THREE.WebGLRenderer; scene?: THREE.Scene };
const dbg: DebugHook = import.meta.env.DEV ? ((window as unknown as { __didi?: DebugHook }).__didi ??= {}) : {};

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const easeOut = (p: number) => 1 - (1 - p) ** 3;

function makeScene() {
  const scene = new THREE.Scene();
  const hemi = new THREE.HemisphereLight(0xfff1e6, 0x7a5646, 1.1); scene.add(hemi);
  const add = (c: number, i: number, x: number, y: number, z: number) => {
    const l = new THREE.DirectionalLight(c, i); l.position.set(x, y, z); scene.add(l); return l;
  };
  add(0xffe4cc, 2.2, 1.4, 2.3, 2.6);                 // key, from her left, above the eye line
  const fill = add(0xe6ecff, 0.8, -2.2, 1.5, 1.8);   // cool fill
  const rims = [add(0xfff0dc, 1.6, -1.0, 2.2, -2.2), add(0xffe8d0, 1.0, 1.2, 1.8, -2.0)];
  return { scene, rims, hemi, fill };
}

function contactShadow(x: number, y: number, z: number) {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d')!, grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, 'rgba(74,20,0,.42)'); grad.addColorStop(1, 'rgba(74,20,0,0)');
  g.fillStyle = grad; g.fillRect(0, 0, 128, 128);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.42),
    new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false }));
  m.rotation.x = -Math.PI / 2; m.position.set(x, y + 0.002, z);
  return m;
}

// x..h place the camera; cx..ch are the visible part (the slot cut by its [data-didi-clip] container) used for the scissor
type Frame = { x: number; y: number; w: number; h: number; cx: number; cy: number; cw: number; ch: number; bot: number; top: number; fov: number; yaw: number; k: number };
const readSlot = (el: HTMLElement): Frame | null => {
  const r = el.getBoundingClientRect();
  if (!r.width || !r.height) return null;
  const [bot, top, fov] = SPANS[(el.dataset.span as Span) ?? 'waist'] ?? SPANS.waist;
  const c = (el.closest('[data-didi-clip]') ?? el).getBoundingClientRect();
  const cx = Math.max(r.left, c.left), cy = Math.max(r.top, c.top);
  const cw = Math.max(0, Math.min(r.right, c.right) - cx), ch = Math.max(0, Math.min(r.bottom, c.bottom) - cy);
  return { x: r.left, y: r.top, w: r.width, h: r.height, cx, cy, cw, ch, bot, top, fov, yaw: Number(el.dataset.yaw ?? 0), k: Number(el.dataset.k ?? 1) };
};
const mix = (a: Frame, b: Frame, t: number): Frame =>
  Object.fromEntries(Object.keys(a).map(k => [k, lerp(a[k as keyof Frame], b[k as keyof Frame], t)])) as Frame;

export function DemoDidi() {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let alive = true;
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.95;
    renderer.setClearColor(0x000000, 0);
    renderer.autoClear = false;
    renderer.domElement.className = 'demo-didi-canvas';
    document.body.append(renderer.domElement);
    const fit = () => renderer.setSize(innerWidth, innerHeight);
    fit(); addEventListener('resize', fit);
    const { scene, rims, hemi, fill } = makeScene();
    const camera = new THREE.PerspectiveCamera(18, 1, 0.05, 30);

    (async () => {
      const [gltf, exp] = await Promise.all([
        new GLTFLoader().loadAsync('/assets/didi/didi_motion.glb'),
        fetch('/assets/didi/expressions.json').then(r => r.json() as Promise<Record<string, Recipe>>),
      ]);
      if (!alive) return;
      const model = gltf.scene;
      scene.add(model);
      model.traverse(o => { o.frustumCulled = false; });
      const head = model.getObjectByName('head') as THREE.Bone;
      model.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(model), hp = head.getWorldPosition(new THREE.Vector3());
      const Z = hp.z, X0 = hp.x;
      const shadow = contactShadow(X0, box.min.y, Z);
      scene.add(shadow);
      const look = applyLook(model);                        // toon + ink + palette + relaxed arms (Tier A)
      // the toon ramp has no cosine fall-off, so the same rig reads ~25 % brighter and flatter than PBR: less ambient
      // and fill keep a visible warm shadow side, and the lit skin lands on the #EB9C77 swatch (measured, report)
      renderer.toneMappingExposure = 0.64; hemi.intensity = 0.5; fill.intensity = 0.55;
      if (import.meta.env.DEV) { dbg.model = model; dbg.look = look; dbg.renderer = renderer; dbg.scene = scene; }
      const face = createFace(model, head, exp);
      const mixer = new THREE.AnimationMixer(model);
      const loops = new Map(gltf.animations.filter(c => c.name.startsWith('Didi_loop_')).map(c => [c.name.slice(10), mixer.clipAction(c)]));
      let loopNow: THREE.AnimationAction | undefined;
      const loop = (name: string) => {
        const next = loops.get(name);
        if (!next || next === loopNow) return;
        next.reset().play();
        if (!loopNow) next.time = Math.random() * next.getClip().duration;   // random phase: repeat visits don't look canned
        loopNow?.crossFadeTo(next, 0.4, false);
        loopNow = next;
      };
      loop('idle_listen');
      await renderer.compileAsync(scene, camera);          // absorb the 250–810 ms first-render stall while hidden
      if (!alive) return;

      // one progress value docks her: slot box AND span move together; between dockings the box snaps (scroll-safe)
      let cur: Frame | null = null, from: Frame | null = null, key = '', t0 = 0, camX = X0;
      const timer = new THREE.Timer(), hw = new THREE.Vector3();
      const lv: Levels = { rms: 0, low: 0, high: 0 }; let voice = 0, voiceCss = '';
      renderer.setAnimationLoop(() => {
        timer.update();
        const dt = Math.min(timer.getDelta(), 0.1), t = timer.getElapsed(), talking = speaking();
        levels(lv); voice = lerp(voice, Math.min(1, lv.rms * 6), toward(dt, 0.06));   // her real loudness lights the zari line
        const vc = voice.toFixed(2);
        if (vc !== voiceCss) { voiceCss = vc; document.documentElement.style.setProperty('--voice', vc); }
        const fz = dbg.freeze;
        if (fz) {
          const a = loops.get(fz.loop);
          if (a && loopNow !== a) { mixer.stopAllAction(); a.reset().play(); loopNow = a; }
          if (a) a.time = fz.time;
          face.resetHead();
          mixer.update(1e-6);                                // a zero step does not re-apply the pose; look.arms is additive
          look.arms(dbg.relax ?? RELAX_DEG);
          face.update(1, 1, { face: fz.face, talking: !!fz.talking, present: false, lite: false });
        } else {
          loop(talking ? TALK[didi.mood] : didi.mood === 'thinking' ? 'think' : 'idle_listen');
          face.resetHead();
          mixer.update(dt);
          look.arms(RELAX_DEG);
          face.update(dt, t, { face: didi.listening && !talking ? 'listening' : FACE[didi.mood], talking, present: didi.present, lite: false });
        }
        if (import.meta.env.DEV) { const fr = (dbg.frames ??= []); fr.push(performance.now()); if (fr.length > 600) fr.shift(); }

        renderer.setScissorTest(false);
        renderer.clear();
        const el = document.querySelector<HTMLElement>('[data-didi-slot]');
        const target = el && readSlot(el);
        if (!target) { renderer.domElement.style.opacity = '0'; return; }
        renderer.domElement.style.opacity = '1';
        const nextKey = `${el!.dataset.didiSlot}|${el!.dataset.span}`;
        if (nextKey !== key) { from = cur; key = nextKey; t0 = performance.now(); }
        const p = from ? easeOut(clamp01((performance.now() - t0) / DOCK_MS)) : 1;
        cur = from && p < 1 ? mix(from, target, p) : target;
        if (p >= 1) from = null;
        const f = cur;

        // camera: level at eye height for full/knee (lens shift), at span centre from waist up; x follows the head up close
        const half = (f.top - f.bot) / 2, centre = f.bot + half;
        const close = clamp01((f.bot - 0.5) / 0.4);
        const camY = lerp(EYE, centre, close);
        head.getWorldPosition(hw);
        camX = lerp(camX, lerp(X0, hw.x, close), toward(dt, 0.1));
        const dist = half / Math.tan(THREE.MathUtils.degToRad(f.fov / 2));
        const yaw = THREE.MathUtils.degToRad(Math.max(-15, Math.min(15, f.yaw)));
        camera.fov = f.fov;
        camera.position.set(camX + Math.sin(yaw) * dist, camY, Z + Math.cos(yaw) * dist);
        camera.lookAt(camX, camY, Z);
        camera.aspect = f.w / f.h;
        const s = (centre - camY) / half;
        camera.setViewOffset(f.w, f.h, -f.x, -f.y - s * f.h / 2, innerWidth, innerHeight);
        camera.updateProjectionMatrix();
        rims[0].intensity = 1.6 * f.k; rims[1].intensity = 1.0 * f.k;
        look.frame(f.k, camera, f.h);
        (shadow.material as THREE.MeshBasicMaterial).opacity = clamp01((0.9 - f.bot) / 0.4);

        renderer.setScissorTest(true);
        renderer.setScissor(f.cx, innerHeight - f.cy - f.ch, f.cw, f.ch);
        renderer.render(scene, camera);
        if (import.meta.env.DEV) { dbg.calls = renderer.info.render.calls; dbg.tris = renderer.info.render.triangles; }
      });
      setReady(true);
    })().catch(e => console.error('Didi failed to load', e));

    return () => {
      alive = false; renderer.setAnimationLoop(null); removeEventListener('resize', fit);
      renderer.dispose(); renderer.domElement.remove();
    };
  }, []);

  useEffect(() => { document.documentElement.dataset.didiReady = ready ? '1' : ''; }, [ready]);
  return null;
}
