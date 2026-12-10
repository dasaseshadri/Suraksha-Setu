// Didi's face and head, layers 2–5 of APP_INTEGRATION.md, run every frame AFTER mixer.update:
// expression (eased toward an expressions.json recipe) → lip sync from the playing audio → blinks and eye darts → head tilt.
import * as THREE from 'three';
import { levels, type Levels } from './voice';

export type Head = { roll?: number; pitch?: number; yaw?: number; nod?: { pitch: number; seconds: number } };
export type Mood = 'neutral' | 'happy' | 'reassuring' | 'thinking' | 'concerned' | 'worried' | 'apologetic';
export type Recipe = Record<string, number | Head | string>;
export interface FaceInput { face: string; talking: boolean; present: boolean; lite: boolean }

const SILENT = 0.02;
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const toward = (dt: number, tau: number) => 1 - Math.exp(-dt / tau);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** expressions.json keys without Left/Right apply to both sides. */
function recipeWeights(r: Recipe | undefined): Record<string, number> {
  const w: Record<string, number> = {};
  for (const [k, v] of Object.entries(r ?? {})) {
    if (typeof v !== 'number') continue;
    if (/(Left|Right)$/.test(k)) w[k] = v; else { w[k] = v; w[k + 'Left'] = v; w[k + 'Right'] = v; }
  }
  return w;
}

/** Blink curve: 70 ms close, 20 ms hold, 120 ms open. Returns -1 when the blink is over. */
function blinkAt(ms: number): number {
  if (ms < 70) return (ms / 70) ** 2;
  if (ms < 90) return 1;
  if (ms < 210) return (1 - (ms - 90) / 120) ** 2;
  return -1;
}

export function createFace(model: THREE.Object3D, head: THREE.Bone, exp: Record<string, Recipe>) {
  // the 12 morph meshes share 43 names; the 4 shoulder correctives are owned by the loops, never written here
  const meshes: { mesh: THREE.Mesh; keys: [string, number][] }[] = [];
  model.traverse(o => {
    const m = o as THREE.Mesh;
    if (m.isMesh && m.morphTargetDictionary)
      meshes.push({ mesh: m, keys: Object.entries(m.morphTargetDictionary).filter(([k]) => !k.startsWith('shoulder')) });
  });
  const headRest = head.quaternion.clone();
  const face: Record<string, number> = {};
  const tilt = { roll: 0, pitch: 0, yaw: 0 };
  const lv: Levels = { rms: 0, low: 0, high: 0 };
  const lip = { jaw: 0, round: 0, wide: 0, press: 0, prevRms: 0 };
  const dart = { x: 0, y: 0, cx: 0, cy: 0 };
  let faceName = '', nodStart = -1, nod = { pitch: 0, seconds: 1 };
  let silentFor = 1, emph = 0, blinkStart = -1, nextBlink = 2, dartAt = 1.5;
  const q = new THREE.Quaternion(), e = new THREE.Euler(), d = THREE.MathUtils.degToRad;

  return {
    /** Call before mixer.update: loops may not key the head, so the tilt below must not accumulate. */
    resetHead() { head.quaternion.copy(headRest); },

    update(dt: number, t: number, c: FaceInput) {
      // 2 · expression
      if (c.face !== faceName) {
        faceName = c.face;
        const h = exp[faceName]?.head as Head | undefined;
        if (h?.nod && !c.lite) { nod = h.nod; nodStart = t; }
        if (Math.random() < 0.6 && blinkStart < 0) blinkStart = t;   // a mood change often comes with a blink
      }
      const target = recipeWeights(exp[faceName]);
      const k = toward(dt, 0.08);                                     // ~250 ms to settle
      for (const key of new Set([...Object.keys(face), ...Object.keys(target)])) face[key] = lerp(face[key] ?? 0, target[key] ?? 0, k);

      // 3 · lip sync: loudness → jaw, spectrum → round (o/u) vs wide (e/i/s), a sudden stop → press (m/b/p)
      levels(lv);
      const jawT = clamp((lv.rms - SILENT) * 6, 0, 0.55);
      lip.jaw = lerp(lip.jaw, jawT, toward(dt, jawT > lip.jaw ? 0.04 : 0.09));
      const voiced = jawT > 0 ? 1 : 0;
      const bright = lv.low + lv.high > 0.05 ? clamp((lv.high - lv.low * 0.55) / 0.2, -1, 1) : 0;
      lip.round = lerp(lip.round, clamp(-bright) * voiced, toward(dt, 0.06));
      lip.wide = lerp(lip.wide, clamp(bright) * voiced, toward(dt, 0.06));
      if (lip.prevRms > 0.05 && lv.rms < SILENT && c.talking) lip.press = 0.4;
      lip.press = Math.max(0, lip.press - dt / 0.12 * 0.4);
      lip.prevRms = lv.rms;
      // emphasis: a new phrase after a pause lifts the brows and nods once
      if (lv.rms < SILENT) silentFor += dt;
      else { if (silentFor > 0.25 && lv.rms > 0.06 && !c.lite) emph = 1; silentFor = 0; }
      emph = Math.max(0, emph - dt / 0.5);

      const w: Record<string, number> = { ...face };
      const max = (key: string, v: number) => { w[key] = Math.max(w[key] ?? 0, v); };   // a happy smile survives speech
      const add = (key: string, v: number) => { w[key] = clamp((w[key] ?? 0) + v); };
      max('jawOpen', lip.jaw); max('mouthFunnel', lip.round * 0.45); max('mouthPucker', lip.round * 0.35);
      for (const s of ['Left', 'Right']) { max('mouthLowerDown' + s, lip.wide * 0.3); max('mouthUpperUp' + s, lip.wide * 0.2); max('mouthPress' + s, lip.press); }
      add('browInnerUp', emph * 0.2);

      // 4 · life: blinks every 3–5 s, small eye darts every 2–4 s; "present" sends the eyes to the column on her left
      if (t > nextBlink && blinkStart < 0) blinkStart = t;
      if (blinkStart >= 0) {
        const b = blinkAt((t - blinkStart) * 1000);
        if (b < 0) { blinkStart = -1; nextBlink = t + 3 + Math.random() * 2; } else { max('eyeBlinkLeft', b); max('eyeBlinkRight', b); }
      }
      if (t > dartAt) { dart.x = (Math.random() - 0.5) * 0.24; dart.y = (Math.random() - 0.5) * 0.14; dartAt = t + 2 + Math.random() * 2; }
      dart.cx = lerp(dart.cx, c.present ? 0.35 : dart.x, toward(dt, 0.05));
      dart.cy = lerp(dart.cy, c.present ? 0.1 : dart.y, toward(dt, 0.05));
      add('eyeLookOutLeft', Math.max(0, dart.cx)); add('eyeLookInRight', Math.max(0, dart.cx));
      add('eyeLookInLeft', Math.max(0, -dart.cx)); add('eyeLookOutRight', Math.max(0, -dart.cx));
      for (const s of ['Left', 'Right']) { add('eyeLookDown' + s, Math.max(0, dart.cy)); add('eyeLookUp' + s, Math.max(0, -dart.cy)); }

      for (const { mesh, keys } of meshes) for (const [key, i] of keys) mesh.morphTargetInfluences![i] = w[key] ?? 0;

      // 5 · head: recipe tilt + its one nod + the emphasis nod + a turn toward the cards while presenting
      const h = (exp[faceName]?.head ?? {}) as Head, kt = toward(dt, 0.08);
      tilt.roll = lerp(tilt.roll, h.roll ?? 0, kt);
      tilt.pitch = lerp(tilt.pitch, h.pitch ?? 0, kt);
      tilt.yaw = lerp(tilt.yaw, (h.yaw ?? 0) + (c.present ? 12 : 0), kt);
      let pitch = tilt.pitch + emph * 3 * Math.sin(Math.PI * (1 - emph));
      if (nodStart >= 0) { const p = (t - nodStart) / nod.seconds; if (p >= 1) nodStart = -1; else pitch += nod.pitch * Math.sin(Math.PI * p); }
      head.quaternion.multiply(q.setFromEuler(e.set(d(pitch), d(tilt.yaw), d(tilt.roll))));
    },
  };
}
