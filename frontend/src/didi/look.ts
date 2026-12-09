// Didi's illustrated look (Tier A, app side only; the GLB is untouched):
// toon materials with a shared stepped ramp, warm shadows, a hard rim, cheek/nose warmth, soft contact shading
// under the chin and arms, a cotton weave on the cloth, an inverted-hull ink outline, the saree palette, and
// relaxed arms re-driven through the upperarm_half / shoulder-corrective rules of APP_INTEGRATION.md.
// Everything is static per frame: nothing here adds motion (prefers-reduced-motion is unaffected).
import * as THREE from 'three';

/** Palette change, reversible: original glTF baseColorFactor (linear) -> new sRGB colour. */
export const PALETTE: Record<string, { was: [number, number, number]; now: string }> = {
  M_Kurta: { was: [0.198, 0.474, 0.053], now: '#D9822B' },      // neon green -> turmeric saffron
  M_Dupatta: { was: [0.672, 0.072, 0.188], now: '#7A1420' },    // hot pink -> maroon
  M_Pink: { was: [0.672, 0.072, 0.188], now: '#EFE3D0' },       // the salwar's material -> ivory
  M_PinkLight: { was: [0.905, 0.165, 0.266], now: '#C99A3E' },  // trims + braid tie -> gold zari
};
const CLOTH = new Set(['M_Kurta', 'M_Dupatta', 'M_Pink', 'M_PinkLight']);
const OUTLINED = new Set(['Body', 'Hair', 'Braid', 'Kurta', 'Salwar', 'Dupatta']);
const INK = 0x2a1206;

// face landmarks in the Body mesh's bind space (glTF axes: +Y up, she faces +Z), measured on the Blender mesh
const NOSE = new THREE.Vector3(0, 1.380, 0.073);
const CHEEK_L = new THREE.Vector3(0.0345, 1.370, 0.041), CHEEK_R = new THREE.Vector3(-0.0345, 1.370, 0.041);
const MOUTH = new THREE.Vector3(0, 1.345, 0.050);            // inner-mouth box centre; lip front is at z 0.063

function ramp(steps: number[]): THREE.DataTexture {
  const d = new Uint8Array(steps.length * 4);
  steps.forEach((v, i) => { const b = Math.round(v * 255); d.set([b, b, b, 255], i * 4); });
  const t = new THREE.DataTexture(d, steps.length, 1, THREE.RGBAFormat);
  t.minFilter = t.magFilter = THREE.NearestFilter; t.generateMipmaps = false; t.needsUpdate = true;
  return t;
}
// skin/cloth: 0.35 / 0.62 / 0.85 / 1.0. Hair: 3 steps with a tight top band (1 texel of 8) = one crisp highlight
const RAMP = ramp([0.35, 0.62, 0.85, 1.0]);
const RAMP_HAIR = ramp([0.32, 0.32, 0.32, 0.62, 0.62, 0.62, 0.62, 1.0]);

/** 128 px tileable plain-weave cotton, authored on a canvas (no download). Mid-grey = no change. */
function weaveTexture(): THREE.CanvasTexture {
  const n = 128, c = document.createElement('canvas'); c.width = c.height = n;
  const g = c.getContext('2d')!, img = g.createImageData(n, n);
  let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const warp = Array.from({ length: n }, () => 0.85 + 0.3 * rnd()), weft = Array.from({ length: n }, () => 0.85 + 0.3 * rnd());
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const over = ((x >> 1) + (y >> 1)) & 1;                     // 2 px threads, over/under
    const along = over ? Math.sin(((y % 2) + 0.5) / 2 * Math.PI) : Math.sin(((x % 2) + 0.5) / 2 * Math.PI);
    const v = 0.5 + 0.18 * (along - 0.5) + 0.12 * ((over ? warp[x] : weft[y]) - 1) + 0.04 * (rnd() - 0.5);
    const b = Math.round(Math.min(1, Math.max(0, v)) * 255), i = (y * n + x) * 4;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = b; img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.NoColorSpace;
  t.anisotropy = 4;
  return t;
}

export interface Look {
  /** Per frame, after mixer.update: relax the arms, then re-drive upperarm_half + shoulder correctives. */
  arms(relaxDeg: number): void;
  /** Per frame, before render: rim strength (slot k), outline pixel size, contact-shading anchors. */
  frame(k: number, camera: THREE.PerspectiveCamera, slotHeightPx: number): void;
  outlines: THREE.Object3D[];
  /** degrees actually dropped last frame per side (after the clamp), for checks */
  lastDrop: Record<string, number>;
  lastAbd: Record<string, number>;
}

export function applyLook(model: THREE.Object3D): Look {
  const weave = weaveTexture();
  const shared = {
    uRim: { value: 0.45 }, uRimColor: { value: new THREE.Color('#FFE8D0') },
    uHead: { value: new THREE.Vector3() }, uArmL: { value: new THREE.Vector3() }, uArmR: { value: new THREE.Vector3() },
    uWeave: { value: weave }, uPixelWorld: { value: 0.001 },
  };

  const toon = (src: THREE.MeshStandardMaterial, meshName: string): THREE.MeshToonMaterial => {
    const name = src.name, isSkin = name === 'M_Skin' || name === 'M_SkinFlat', isHair = name === 'M_Hair';
    const m = new THREE.MeshToonMaterial({
      name, color: src.color.clone(), map: src.map, side: src.side, gradientMap: isHair ? RAMP_HAIR : RAMP,
      transparent: src.transparent, alphaTest: src.alphaTest,
    });
    const p = PALETTE[name]; if (p) m.color.set(p.now);
    const tint = isSkin ? new THREE.Vector3(1.10, 0.86, 0.76) : isHair ? new THREE.Vector3(1.0, 0.95, 0.92) : new THREE.Vector3(1.04, 0.93, 0.90);
    const weaveAmt = CLOTH.has(name) ? 0.12 : 0.0;
    const contact = isSkin || CLOTH.has(name) ? 1.0 : 0.0;
    const warmFace = isSkin && meshName === 'Body' ? 1.0 : 0.0;
    m.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, shared, {
        uShadowTint: { value: tint }, uWeaveAmt: { value: weaveAmt }, uContact: { value: contact }, uWarmFace: { value: warmFace },
        uNose: { value: NOSE }, uCheekL: { value: CHEEK_L }, uCheekR: { value: CHEEK_R },
      });
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vBind; varying vec3 vWorld2;')
        .replace('#include <morphtarget_vertex>', '#include <morphtarget_vertex>\nvBind = transformed;')
        .replace('#include <project_vertex>', '#include <project_vertex>\nvWorld2 = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', `#include <common>
varying vec3 vBind; varying vec3 vWorld2;
uniform float uRim; uniform vec3 uRimColor; uniform vec3 uShadowTint; uniform float uWeaveAmt; uniform sampler2D uWeave;
uniform float uContact; uniform vec3 uHead; uniform vec3 uArmL; uniform vec3 uArmR;
uniform float uWarmFace; uniform vec3 uNose; uniform vec3 uCheekL; uniform vec3 uCheekR;
float lum3(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }`)
        .replace('#include <map_fragment>', `#include <map_fragment>
// cheek + nose warmth (bind space, so it rides every morph and pose)
if (uWarmFace > 0.0) {
  float w = exp(-dot(vBind - uCheekL, vBind - uCheekL) / 0.00045) + exp(-dot(vBind - uCheekR, vBind - uCheekR) / 0.00045)
          + 0.7 * exp(-dot(vBind - uNose, vBind - uNose) / 0.00012);
  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.10, 0.86, 0.82), 0.55 * clamp(w, 0.0, 1.0));
}
// cotton weave: tri-planar on the bind position (the cloth meshes have no usable UVs), 1 tile = 3 cm
if (uWeaveAmt > 0.0) {
  vec3 bw = abs(normalize(cross(dFdx(vBind), dFdy(vBind)))); bw /= (bw.x + bw.y + bw.z + 1e-4);
  vec3 q = vBind / 0.03;
  float wv = texture2D(uWeave, q.yz).r * bw.x + texture2D(uWeave, q.xz).r * bw.y + texture2D(uWeave, q.xy).r * bw.z;
  diffuseColor.rgb *= 1.0 + uWeaveAmt * (wv - 0.5) * 2.0;
}`)
        .replace('#include <opaque_fragment>', `
{
  // warm shadows: the darker the toon band, the more the shadow is pushed toward warm (never grey)
  float s = lum3(outgoingLight) / max(lum3(diffuseColor.rgb), 1e-3);
  outgoingLight *= mix(uShadowTint, vec3(1.0), smoothstep(0.45, 0.95, s));
  // soft contact shading: under the jaw (head bone) and in the armpits, no shadow maps
  if (uContact > 0.0) {
    vec3 d = vWorld2 - uHead;
    float chin = smoothstep(0.012, -0.012, d.y) * smoothstep(-0.12, -0.035, d.y) * (1.0 - smoothstep(0.035, 0.085, length(d.xz)));
    vec3 al = vWorld2 - uArmL, ar = vWorld2 - uArmR;
    float pit = (1.0 - smoothstep(0.03, 0.085, length(al))) * smoothstep(0.03, -0.03, al.y)
              + (1.0 - smoothstep(0.03, 0.085, length(ar))) * smoothstep(0.03, -0.03, ar.y);
    outgoingLight *= 1.0 - uContact * (0.32 * chin + 0.22 * clamp(pit, 0.0, 1.0));
  }
  // toon rim: a hard Fresnel band on the top and side edges, coloured #FFE8D0, strength from the slot's k
  vec3 vdir = normalize(vViewPosition);
  float fres = 1.0 - clamp(dot(normal, vdir), 0.0, 1.0);
  float band = smoothstep(0.70, 0.74, fres) * smoothstep(-0.25, 0.35, normal.y + 0.45 * abs(normal.x));
  outgoingLight += uRimColor * uRim * band * (0.35 + 0.65 * diffuseColor.rgb);
}
#include <opaque_fragment>`);
    };
    m.customProgramCacheKey = () => `didi-toon-${isSkin ? 's' : isHair ? 'h' : 'c'}`;
    return m;
  };

  // 1 · materials
  const cache = new Map<string, THREE.MeshToonMaterial>();
  const meshes: THREE.Mesh[] = [];
  model.traverse(o => { const m = o as THREE.Mesh; if (m.isMesh) meshes.push(m); });
  for (const mesh of meshes) {
    const meshName = mesh.parent && !(mesh.parent as THREE.Bone).isBone && mesh.parent.type === 'Group' && mesh.name.match(/_\d+$/) ? mesh.parent.name : mesh.name;
    const swap = (mat: THREE.Material) => {
      const s = mat as THREE.MeshStandardMaterial;
      if (!s.isMeshStandardMaterial) return mat;
      const key = `${s.name}|${s.name === 'M_Skin' && meshName === 'Body' ? 'face' : ''}`;
      if (!cache.has(key)) cache.set(key, toon(s, meshName));
      return cache.get(key)!;
    };
    mesh.material = Array.isArray(mesh.material) ? mesh.material.map(swap) : swap(mesh.material);
  }

  // 2 · ink outline: inverted hull sharing geometry, skeleton and morph weights (same array object)
  const outlineMat = (mouthMask: boolean) => {
    const m = new THREE.MeshBasicMaterial({ color: INK, side: THREE.BackSide });
    m.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, { uPixelWorld: shared.uPixelWorld, uOutlinePx: { value: 1.5 }, uMouth: { value: MOUTH } });
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nuniform float uPixelWorld; uniform float uOutlinePx; varying vec3 vBind;')
        .replace('#include <morphtarget_vertex>', '#include <morphtarget_vertex>\nvBind = transformed;')
        .replace('#include <skinning_vertex>', `#include <skinning_vertex>
{
  vec4 mvp = modelViewMatrix * vec4(transformed, 1.0);
  float w = clamp(uOutlinePx * uPixelWorld * -mvp.z, 0.0006, 0.0035);   // ~1.5 px on screen, 0.6-3.5 mm
  transformed += normalize(objectNormal) * w;
}`);
      if (mouthMask) sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vBind; uniform vec3 uMouth;')
        .replace('void main() {', `void main() {
  // no ink inside the mouth: the inner lips and the mouth corners sit behind the lip front (z 0.063)
  vec3 m = vBind - uMouth;
  if (abs(m.x) < 0.030 && abs(m.y) < 0.020 && vBind.z < 0.058) discard;`);
    };
    m.customProgramCacheKey = () => `didi-ink-${mouthMask ? 'm' : 'x'}`;
    return m;
  };
  const inkBody = outlineMat(true), ink = outlineMat(false);
  const outlines: THREE.Object3D[] = [];
  for (const mesh of meshes) {
    const owner = OUTLINED.has(mesh.name) ? mesh.name : mesh.parent && OUTLINED.has(mesh.parent.name) ? mesh.parent.name : '';
    if (!owner || !(mesh as THREE.SkinnedMesh).isSkinnedMesh) continue;
    const src = mesh as THREE.SkinnedMesh;
    const o = new THREE.SkinnedMesh(src.geometry, owner === 'Body' ? inkBody : ink);
    o.name = src.name + '_ink';
    o.bind(src.skeleton, src.bindMatrix);
    o.bindMode = src.bindMode;
    if (src.morphTargetInfluences) { o.morphTargetInfluences = src.morphTargetInfluences; o.morphTargetDictionary = src.morphTargetDictionary; }
    o.position.copy(src.position); o.quaternion.copy(src.quaternion); o.scale.copy(src.scale);
    o.frustumCulled = false;
    src.parent!.add(o); outlines.push(o);
  }

  // 3 · arms: additive drop about the chest's forward axis, clamped so the hands keep clear of the kurta
  const bone = (n: string) => model.getObjectByName(n) as THREE.Bone;
  const chest = bone('spine_03'), headB = bone('head');
  const side = (s: 'l' | 'r') => ({ s, up: bone('upperarm_' + s), half: bone('upperarm_half_' + s), low: bone('lowerarm_' + s),
    base: new THREE.Quaternion(), wrote: new THREE.Quaternion(2, 2, 2, 2) });
  const arms = [side('l'), side('r')];
  model.updateMatrixWorld(true);
  const chestRest = chest.getWorldQuaternion(new THREE.Quaternion());
  const qa = new THREE.Quaternion(), qp = new THREE.Quaternion(), qp2 = new THREE.Quaternion(), qc = new THREE.Quaternion();
  const qr = new THREE.Quaternion(), qi = new THREE.Quaternion(), qd = new THREE.Quaternion();
  const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3(), v4 = new THREE.Vector3();
  const fwd = new THREE.Vector3(), d = new THREE.Vector3();
  const lastDrop: Record<string, number> = { l: 0, r: 0 }, lastAbd: Record<string, number> = { l: 0, r: 0 };
  const morphMeshes = meshes.filter(m => m.morphTargetDictionary && 'shoulderUp_L' in m.morphTargetDictionary);
  const MIN_ABD = 17;   // deg off the torso. Measured (tools/hands.py): a 24 deg drop put the middle fingertip 9 mm into the kurta;
                        // at 17 deg (a 13.4 deg drop on the current loops) the middle_03 joint keeps 3.1 cm, the fingertip ~1 cm

  return {
    outlines, lastDrop, lastAbd,
    arms(relaxDeg: number) {
      model.updateMatrixWorld(true);
      chest.getWorldQuaternion(qc);
      // the chest's turn away from its bind pose (bone axes are not world axes, so use the delta)
      qd.copy(qc).multiply(qi.copy(chestRest).invert());
      const fwdW = fwd.set(0, 0, 1).applyQuaternion(qd);          // she faces +Z
      const upW = v3.set(0, 1, 0).applyQuaternion(qd);
      qr.copy(chestRest).multiply(qi.copy(qc).invert());          // world -> chest-rest frame
      const corr: Record<string, number> = {};
      for (const a of arms) {
        const sg = a.s === 'l' ? 1 : -1;                          // her left is +X
        // additive and idempotent: if nothing re-posed the bone since our last write (paused mixer, a loop that
        // does not key it), start again from the pose we were given rather than stacking another drop
        if (a.wrote.equals(a.up.quaternion)) a.up.quaternion.copy(a.base); else a.base.copy(a.up.quaternion);
        a.up.getWorldPosition(v1); a.low.getWorldPosition(v2); d.subVectors(v2, v1).normalize();
        // abduction in the chest's frontal plane (0 = hanging straight down, + = away from the body)
        const outAx = v4.crossVectors(upW, fwdW).normalize().multiplyScalar(sg);   // up x fwd = her left (+X)
        const abd = THREE.MathUtils.radToDeg(Math.atan2(d.dot(outAx), Math.max(1e-4, -d.dot(upW))));
        const drop = Math.max(0, Math.min(relaxDeg, abd - MIN_ABD));
        if (drop > 0) {
          a.up.parent!.getWorldQuaternion(qp);
          qa.setFromAxisAngle(fwdW, THREE.MathUtils.degToRad(drop) * -sg);
          qp2.copy(qp).invert().multiply(qa).multiply(qp);           // local' = P^-1 * Qworld * P * local
          a.up.quaternion.premultiply(qp2);
          a.up.updateMatrixWorld(true);
        }
        // upperarm_half = slerp(identity, upperarm, 0.5)  (APP_INTEGRATION.md; three's slerp takes the short path)
        a.half.quaternion.identity().slerp(a.up.quaternion, 0.5);
        // shoulder correctives from the arm direction in the chest's rest frame (tools/app_drive.py, glTF axes)
        a.up.getWorldPosition(v1); a.low.getWorldPosition(v2); d.subVectors(v2, v1).normalize().applyQuaternion(qr);
        const S = a.s === 'l' ? 'L' : 'R';
        const up = THREE.MathUtils.clamp(d.y / 0.95, 0, 1), fw = THREE.MathUtils.clamp(d.z, 0, 1) * (1 - up);
        corr['shoulderUp_' + S] = up; corr['shoulderFwd_' + S] = fw;
        lastDrop[a.s] = drop; lastAbd[a.s] = abd;
        a.wrote.copy(a.up.quaternion);
      }
      for (const m of morphMeshes) for (const [k, v] of Object.entries(corr)) {
        const i = m.morphTargetDictionary![k]; if (i !== undefined) m.morphTargetInfluences![i] = v;
      }
    },
    frame(k: number, camera: THREE.PerspectiveCamera, slotHeightPx: number) {
      shared.uRim.value = 0.18 * k;
      shared.uPixelWorld.value = 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) / Math.max(1, slotHeightPx);
      headB.getWorldPosition(shared.uHead.value);
      arms[0].up.getWorldPosition(shared.uArmL.value); arms[1].up.getWorldPosition(shared.uArmR.value);
    },
  };
}
