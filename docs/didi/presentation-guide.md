# Didi in 3D: presentation guide (study, 2026-12-08)

This guide is for the engineer and designer building the three screens on 2026-12-09: the scroll story landing, the main page with the Didi widget, and the agent screen with source text. Every recommendation points to a screenshot or a measurement. **UNVERIFIED** marks anything I could not check.

- Screenshots: `didi-ui-practice\shots\didi-3d-study\` (named `NN_*.png` below).
- Probe code (throwaway): `C:\dev\suraksha-practice\didi-3d-study\`. `probe.html` renders any number of side-by-side cells. Every query key can be set globally or per cell: `cells=f=hero&fov=12|f=hero&fov=40`, with keys `f fov yaw camh light tm exp loop t face bg cw ch guides measure`. `measure=1` returns the median displayed colour of each mesh, using an ID pass. `antiref.html` reproduces the other attempt. `comp.html` is the performance harness.
- Machine: Intel Iris Xe (ANGLE/D3D11), Chrome 158, DPR 1.25. All renders use three r187, the same three.js the app uses.

---

## 1. Asset facts (`didi_motion.glb`, measured)

| Fact | Value | How measured |
|---|---|---|
| File | 6.32 MB raw, **2.38 MB gzip -6**. No Draco or meshopt | file size; Python gzip |
| Geometry | 52,740 tris, 29,246 verts, 21 meshes (three.js splits Kurta into `Kurta_1` and `Kurta_2`), 1 skin with 64 joints | GLB JSON |
| Morphs | 43 targets on 12 meshes. 969 of 1,799 accessors are sparse | GLB JSON |
| Animations | 6 loops plus `Didi_reel` (19 s, not used by the app; roughly 1 MB of keys) | GLB JSON |
| Materials | 15, all Principled: metallic 0, roughness 0.8, **opaque, double-sided**, no normal maps. Textures: `T_Skin` 2048 atlas (100 KB PNG) and `T_Eye` (39 KB PNG). GLTFLoader tags both as sRGB | GLB JSON |
| Origin / axes | Origin between the feet at floor level (y=0). Y up. **She faces +Z. Her left is +X** | bbox, bindi z=+0.057 |
| Height | 1.58 m to the top of the hair. Feet at 0 | bbox |
| Key heights (bind) | eye line **1.42** · head bone 1.32 · neck_01 1.24 · spine_03 0.99 · spine_02 0.91 · spine_01 0.84 · pelvis 0.76 · elbow (lowerarm) **1.00** · wrist 0.86 · knee (calf) **0.44** | bone world positions |
| Head bone x/z | x 0, z −0.021. Use this as the look-at point | — |
| Bones the app needs | `head`, `neck_01`, `spine_01/02/03`, `pelvis`, `clavicle_*`, `upperarm_*`, `upperarm_half_*`, `lowerarm_*`, `lowerarm_twist_01_*`, `hand_*` + fingers, `braid_01-03`, `dupatta_{l,r}_01-02`, `Root` | node list |
| Width in motion | fingertips reach **\|x\| ≤ 0.387 m** across all 6 loops, so give her **0.84 m** of width | 80 samples per loop |
| Hands in motion | wrists range from **0.63 to 0.85 m** and fingertips sit about 8 cm lower. **Any bottom crop between about 0.55 and 0.86 m makes her hands pop in and out of the frame** | same |
| Body sway | Pelvis and head move together sideways by 3–9 cm (idle −3.8 to +4.7 cm). The sway is a **translation**, not a lean | same |
| Load, local cold | fetch 68 ms + parse 128–191 ms | `probe.html` timing |
| Load, **Fast 4G** (DevTools) | fetch **6.5 s**, first frame **8.1 s**. About 2.5 s gzipped (**UNVERIFIED**: the study server does not gzip) | DevTools emulate |
| First-render shader compile | **250–810 ms** stall, measured 10 times | `antiref.html` warm-up timer |

Per-loop motion (80 samples per loop):

| Loop | Length | Head travel | Hands lowest / highest (wrist) | Note |
|---|---|---|---|---|
| idle_listen | 4.0 s | 8.6 cm | 0.68 / 0.84 | mostly lateral sway |
| talk_neutral | 3.0 s | 9.8 cm | 0.65 / 0.83 | hands come forward (z 0.26) |
| talk_happy | 4.0 s | 9.2 cm (**8 cm vertical bob**) | 0.63 / 0.85 | the busiest. In a 150 px widget the head bobs 25 px, at up to 4 px a frame |
| talk_reassure | 2.9 s | 8.3 cm | 0.65 / 0.83 | |
| talk_sad | 3.0 s | 3.3 cm | 0.68 / 0.83 | calmest talk loop |
| think | 3.2 s | 4.4 cm | 0.68 / 0.83 | calm |

Every loop holds a mild A-pose with the arms away from the body (`10_loops_fullfigure_contact.png`). The loops barely differ at full-figure size. They read in the face and hands at waist-up and closer.

---

## 2. Anti-reference diagnosis (why it looked "randomly rendered")

`suraksha-saathi/src/components/Didi3DCanvas.tsx` is almost a copy of our `Didi.tsx`: same FOV 18, same AgX tone mapping, same four lights, same `setViewOffset` projection. **The lighting is not what went wrong. The framing, compositing and timing are.** I reproduced its exact maths, slot sizes and fills in `antiref.html`. I did not run the Next app.

1. **Didi drifts out of her box on scroll.** The code eases the projected rectangle toward the slot (`toward(dt, 0.12)`) every frame, including while the page scrolls. It also eases the clip-path, so she gets drawn over whatever sits under the eased rectangle. At a 1500 px/s flick she sits **157 px below her slot** (fixed-step 60 fps simulation of their code). Steady-state drift is speed × 0.12 s. See `42_antiref_scroll_lag_frozen.png`: she stands over the card border and its label. With the rectangle snapped to the slot, the drift is 0 px (`43_scroll_snap_no_lag.png`).
2. **The figure doesn't fit its crop.**
   - The waist framing goes into 1:1 circles (`w-20 h-20 rounded-full` at 80 px, `w-52 h-52` at 208 px), and a `999px` clip-path makes the crop a circle (`40_antiref_repro_slots.png`).
   - In the 80 px widget she shows torso and face, and **the face is about 20 px**: no expression reads.
   - The landing slot is a 268×270 square for a full figure that needs 0.5 W/H, so she stands 270 px tall in a lot of empty box.
   - The waist crop line is spine_01 + 0.08 × H = **0.96 m, right at the elbow (1.00 m)**, so the arms are cut at a joint.
3. **The slot fills compete with her colours.** The slots use mint/emerald (`bg-emerald-50`, `border-emerald-700/40`, "Didi" badges in emerald) right next to her green kurta. The decided rule is that only Didi carries the green and pink.
4. **Two motions with two timings.** When the screen changes, the rectangle eases with τ = 0.12 s while the framing eases with τ = 0.25 s, so she slides and zooms out of step. When the old slot unmounts, the else branch hides the canvas (`inset(100% …)`) and she blinks out, then flies in from the old position. **UNVERIFIED** visually; this is read from the code path.
5. **Fragile clipping and wasted work.**
   - `clipTop = Math.max(rect.y, 100)` hard-codes a 100 px header, but their header wraps to two rows on mobile.
   - The canvas sits at z-index 30 above content.
   - It renders every frame even when the slot is scrolled off screen.
   - `ready` fires before the first frame. Our measurement shows the first render stalls 250–810 ms compiling shaders, so she pops in after a hitch.
6. **The mockup (`suraksha-saathi-mockup/index.html`) uses no 3D at all.** Didi is a generic SVG cartoon (teal sari, not her green and pink) in mint circles with a pulsing aura ring, a CSS "breathe" scale loop, and a mouth that flaps every 0.34 s regardless of audio (`45_mockup_svg_didi_landing.png`, `46_mockup_svg_didi_agent.png`, `47_mockup_svg_didi_widget.png`). The same avatar repeats at the same size on every screen. It is the "chatbot avatar in a circle" trope, and it is off-model next to the real Didi. The perpetual animation also made Playwright report "element is not stable" indefinitely.
7. **Shared with our app:** AgX desaturates her (section 4).

The same three slots rendered with this guide's recipe are in `41_antiref_slots_fixed_recipe.png`.

---

## 3. Framing table

**Rule:** a framing is a vertical world span `[bot, top]` that fills the slot height. `dist = (top − bot) / 2 / tan(fov / 2)` and `camera.z = −0.021 + dist`. The slot width only crops the sides, so every slot needs the **minimum W/H** given below or her hands are cut off (`70_widget_size_framings.png`, `71_mobile_390_framings.png` show the failure at 0.40–0.43).

| Placement | fov | span bot → top (m) | camera pos | look-at | min W/H | Proven at | Screenshot |
|---|---|---|---|---|---|---|---|
| **Hero, full figure** (intros) | **20** | −0.032 → 1.675 | (0, **1.42**, 4.818), level at eye height + lens shift | frame centre lands at y 0.822 | **0.50** | 310×620 desktop, 215×430 mobile | `73_hero_and_34_correct_aspect.png`, `74_mobile_hero_correct_aspect.png` |
| **3/4 (knee-up)** | 18 | **0.50** → 1.667 | (0, 1.42, 3.663) + lens shift | 1.083 | **0.74** | 340×460 | `75_three_quarter_0.50m.png` (a 0.60 m crop clips the fingertips: `73`) |
| **Waist-up** (docked beside content) | 18 | **0.90** → 1.659 | (0, 1.28, 2.375), level | (0, 1.28, −0.021) | 0.75–0.80 | 300×380, 170×215 mobile | `72_recommended_framings_desktop.png`, `41_…` |
| **Head & shoulders** (agent, compact) | 18 | **1.08** → 1.651 | (0, 1.366, 1.782), level | (0, 1.366, −0.021) | 0.80–0.86 | 240×280, 170×215 | `72_…`, `20_fov_compare_head_shoulders.png` |
| **Widget, bust** (96–200 px tall) | 18 | **1.17** → 1.635 | (0, 1.403, 1.448), level, **x locked to the head bone** | (head.x, 1.403, −0.021) | 0.80 | 96×120, 128×160, 160×200 | `70_widget_size_framings.png`, `74_…` |

Why these values:
- **FOV 18–20.** FOV 10–24 flatters her. At 40 the nose grows and the ears vanish. At 55 the face bulges, and in full figure the sandals hide behind the salwar and she looks top-heavy (`20_fov_compare_head_shoulders.png`, `21_fov_compare_hero.png`). Below 12 the camera sits 5–10 m away and depth goes flat. Use 18 for everything close and 20 for the hero.
- **Camera height.** For full figure and 3/4, put the camera **level at eye height (1.42 m) and use a lens shift**, not a level camera at frame centre (0.82 m) and not a tilted camera. Eye level meets her eyes, slightly enlarges the head, and keeps verticals straight. A camera at hip height looks up at her chin and makes her small-headed (`22_camera_height_hero_fov24.png`, `73_…` left vs middle). A tilted camera adds keystone. Waist-up and closer: a level camera at span centre is already near eye height (1.28–1.40 m).
  - Lens shift in the probe: `camera.setViewOffset(W, H, 0, −s·H/2, W, H)` with `s = (spanCentre − 1.42) / halfSpan`.
  - In the app's shared canvas, fold it into the existing call: `setViewOffset(rect.w, rect.h, −rect.x, −rect.y − s·rect.h/2, innerWidth, innerHeight)`. **UNVERIFIED in the app**; verified only in the probe's per-viewport path.
- **Crop between joints.** Waist-up stops at 0.90 m, above the highest wrist (0.853), so her hands never enter and leave the frame. Head & shoulders stops at 1.08 m, above the elbows (1.00). The 3/4 shot stops at 0.50 m, below the fingertips and above the knee (0.44). Our current docked crop (spine_01, 0.84 m) and the anti-reference (0.96 m) both cut at a hand or elbow.
- **Widget size.** At 96–160 px tall the full figure's face is about 12–20 px, unreadable (`70_…`). Bust and "face" both read. Pick bust, because the collar and dupatta keep her colours in frame.
- **3/4 turn toward content.** To have her face a panel on the **right of the screen, use camera yaw −10° to −12°** (orbit toward her right) plus the head yaw and eyes from `face.ts` "present". At ±25° the dupatta's dark back slit shows at the shoulder (TECHDEBT 10d) and the braid pokes out (`60_three_quarter_yaw.png`). **Cap the camera yaw at 15°.**

---

## 4. Lighting and colour recipe

I measured the median displayed colour per mesh with an ID-pass and readPixels, then compared it to the character sheet (ASSETS.md). Values are the 85th-percentile "lit" tone, waist-up, talk_neutral at 0.5 s.

| Setting | Skin (sheet #eb9c77, C 40) | Kurta (#7bb741) | Dupatta (#d64c78) | Verdict |
|---|---|---|---|---|
| **AgX** + current lights (both apps today) | #cd9d84, **C 25**, ΔE 16 | #92a761, ΔE 27 | #ce7583, ΔE 22 | dusty and grey-pink: AgX drains her chroma |
| RoomEnvironment IBL only, AgX | #ddbba9, **C 17**, ΔE 25 | ΔE 33 | ΔE 33 | washed out, the "grey skin" failure |
| Neutral ×1 | #e5885c, C 50, ΔE 11 | ΔE 9 | ΔE 12 | **orange and over-tanned** (`31_…`) |
| **ACES Filmic ×0.95 + p3 lights** | **#e2a479, C 36, ΔE 7.7** | #93b749, ΔE 10 | #e86680, ΔE 11 | **closest overall, warm and alive** |
| None (linear) ×0.9 | #eb926a | #7eab40 | #dd4f6e | close, but highlights clip with no roll-off |

Screenshots: `30_lights_light_vs_dark_bg.png` (rigs), `31_tonemap_p3_light_vs_dark.png` (tone mappers, both grounds), `32_aces_rim_exposure.png` (rim and exposure).

**Recipe (three r187).** Positions are in Didi space; she faces +Z.
```js
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.95;
scene.add(new THREE.HemisphereLight(0xfff1e6, 0x7a5646, 1.1));          // warm sky, brown bounce
key  = DirectionalLight(0xffe4cc, 2.2) at ( 1.4, 2.3,  2.6)            // from her left, above eye line (screen right)
fill = DirectionalLight(0xe6ecff, 0.8) at (-2.2, 1.5,  1.8)            // soft cool fill
rimA = DirectionalLight(0xfff0dc, 1.6 * k) at (-1.0, 2.2, -2.2)        // behind her right shoulder
rimB = DirectionalLight(0xffe8d0, 1.0 * k) at ( 1.2, 1.8, -2.0)        // behind her left shoulder
// k = 1 on light grounds (#FAFAFA, #FFFFFF, #FDEBDD); k = 2.5 on dark brown (#3A2218)
```
- **Rim on dark grounds is required.** Hair against #3A2218 separates by ΔE 6 with no rim, 8 at k=1, and **16 at k=2.5** (`32_…` bottom row). On light grounds k=2.5 lifts the dupatta toward pastel (ΔE 19), so keep k=1 there. Drive `k` from the ground behind her, and ease it when a scroll section changes colour.
- **No IBL / RoomEnvironment** for her (the grey result above). No shadows from lights (none are cast today; they would cost a shadow pass).
- **Contact shadow** only on full-figure and 3/4 framings: the existing radial gradient `rgba(74,20,0,.42)` on a 0.8 × 0.42 m plane at the feet. Fade it with the framing (opacity 1 − f) as `Didi.tsx` does. It grounds her on #FAFAFA (`73_…`). Waist-up and closer need no shadow; a flat saffron-tint plate (#FDEBDD, radius 16–24 px) behind the slot is enough (`41_…`, `72_…`).
- **Grounds.** #FAFAFA, white and #FDEBDD all work with k=1. Never use green, mint or pink grounds, because she carries those colours. The doorway interior gradient (#3A2218 → #7A4A30) works with k=2.5.
- Changing the tone mapper changes every material at once, so A/B it against the doorway before committing. ACES shifts skin hue from 51° to 60°, slightly toward yellow; if the designer prefers redder skin, try exposure 0.9 (**UNVERIFIED**).

---

## 5. Motion recipe

**Loops per state.** APP_INTEGRATION.md stands as written. Additions:
- **Widget (bust):** idle_listen while waiting, talk_* while speaking. **Lock the camera x to the head bone x every frame** (τ ≤ 0.1 s). The sway is a whole-body translation: in a 150 px bust it moves her head **30–35 px sideways** with a fixed camera, 24–33 px with a 0.5 s follow, 12–20 px with 0.15 s, and **0 px when locked**, while vertical bob stays 1.3–3.4 px (`probe.html` measurement, section 1 data). Prefer talk_reassure or talk_neutral over talk_happy in the widget: talk_happy still bobs 22 px vertically at that size.
- **Waist-up / agent:** the head drifts 57 px sideways at 480 px tall with a fixed camera, and 44 px with a 0.5 s follow. Use τ ≤ 0.15 s: in the bust that halved the drift, and locking it removed it entirely (waist-up τ 0.15 not measured separately). Keep body loops as they are; the hands stay out of frame at the 0.90 m crop.
- **Hero / full figure:** fixed camera. The sway is 31 px in 600 px (5 %) and reads as natural weight shift.
- **Do not add** CSS breathing or scale pulses on her canvas or slot. The loops already breathe, and stacking a second motion is what looked twitchy in the mockup.

**Life layers.** Blinks every 3–5 s (210 ms curve) and eye darts every 2–4 s, as in `face.ts`, are right for waist-up and closer. In the 96–128 px widget the darts are below a pixel or two: keep blinks, drop darts (**UNVERIFIED** visually).
- **Cursor gaze:** eyes only, `eyeLook*` ≤ 0.35 horizontal and ≤ 0.15 vertical, low-passed at τ 0.2 s; head yaw ≤ 8° at τ 0.6 s. Pause it while she talks except toward the content she is presenting (**UNVERIFIED**, not rendered).

**Entrance (landing hero).**
1. Load the GLB, then `await renderer.compileAsync(scene, camera)` and render one frame with the canvas at opacity 0, to absorb the measured 250–810 ms shader stall.
2. Fade the canvas from 0 to 1 over 600 ms ease-out (`--ease-out`) while the slot rises 16 px.
3. Start idle_listen at a random phase so repeat visits don't look canned.
4. Change the expression after she is visible: neutral, then happy, with the 250 ms face ease.

**Exit / dock (hero → waist-up, widget → agent).** Drive **one progress value p (650 ms, ease-out)** that interpolates *both* the slot rectangle and the span `[bot, top]`, and derive the camera from them. One clock means no drift and no zoom-versus-slide mismatch (anti-reference failures 1 and 4).
- Widget → agent: p moves the rectangle from the widget to the left column and the span from bust (1.17) to waist-up (0.90).
- Camera yaw 0 → −10° starts after p > 0.8.
- The right-hand source panel enters with a 150 ms stagger after she lands.
- The rectangle ease is only for these transitions. **During scroll or resize, snap the rectangle to the slot every frame.**

**Scroll-driven landing.**
- **Can scrub with scroll:** the pinned slot's rectangle, the framing span (full → 3/4 → waist-up), camera yaw (≤ 15°), rim k and the ground colour behind her, canvas opacity. Map scroll position to these targets directly; at most ease the *span* with τ ≈ 80 ms to hide wheel steps.
- **Must play in real time:** body loops (mixer time), crossfades (0.4 s), blinks, lip sync, expression easing. Scrubbing mixer time makes mocap play backwards and stutter (reasoned from the clips, **UNVERIFIED** visually).
- **Narrated beats** should be triggered when a section crosses a threshold, then play in time.

---

## 6. Compositing: patterns compared, recommendation per screen

All three patterns were measured with `comp.html` in the DevTools Chrome (Iris Xe, DPR 1.25, 1280×732, 5 s each). The slots were a widget at 160×200 and an agent stage at 380×480.

| Pattern | Placements | fps (baseline 61.5) | JS ms/frame median / p95 | CPU+GPU ms (`gl.finish` sample) | Load to ready | GL contexts | JS heap |
|---|---|---|---|---|---|---|---|
| **a** one fullscreen canvas, scissor + viewOffset | widget + agent | 47.2 | 4.1 / 6.1 | 4.6 | 428 ms | 1 | 162 MB* |
| **b** one canvas + renderer + GLB per placement | widget + agent | 48.0 | 3.6 / 5.7 | 3.4 | **845 ms** | **2** | **228 MB*** |
| a | agent only | 50.0 | 2.7 / 3.5 | 2.8 | 281 | 1 | — |
| b | agent only | 56.4 | 2.2 / 3.4 | 2.0 | 266 | 1 | — |
| a | hero only | 55.6 | 1.8 / 3.4 | 1.9 | 363 | 1 | — |
| a | widget + agent @DPR 2 | 55 | 4.8 / 7.8 | 4.8 | — | 1 | — |
| b | widget + agent @DPR 2 | 48.8 | 4.1 / 7.1 | 4.0 | 705 | 2 | 251 MB* |
| **c** pre-rendered VP9 loops in `<video>` | widget + agent | 42.4† | **0 / 0.1** | **0** | **87 ms** | **0** | 86 MB |
| Our app today (5192, intro) | hero | `__didiFps` 60 | — | — | — | 1 (1600×915) | — |

How to read the table:
- **Frame cost is the trustworthy number:** 2–5 ms per frame leaves ample headroom at 16.7 ms on this laptop.
- The fps spread (42–56 against a 61.5 baseline) is harness noise from iframe and automation runs. † Pattern c draws nothing, so its rAF rate is not a cost.
- \* Heap includes leftovers from earlier runs; the meaningful number is the **delta, about +66 MB for each extra GLB copy** (b vs a).
- A fullscreen canvas costs only ~0.5 ms more than a slot-sized one (a vs b, agent only).
- The Playwright window throttled WebGL pages to ~1 fps, so all fps numbers come from the DevTools Chrome.
- Video loops: 3 s VP9 at 1.5 Mbps is **163 KB** for the 200×250 px widget and **394 KB** for the 475×600 px agent stage (`50_mode_c_video_loops.png`). Chrome kept transparency (the slot tint shows through). **UNVERIFIED** on Safari, which does not play WebM alpha: bake each loop on its known ground colour, or add HEVC-alpha. The loops were recorded in real time, so the seams are **UNVERIFIED**; render them frame-exact offline for production.

**Recommendation:**
- **Agent screen: pattern a**, one live canvas. She talks with live lip sync, so she must be live. Waist-up 300×380+, or head & shoulders on a narrow column; yaw −10° toward the sources.
- **Main page widget: pattern a, the same canvas instance as the agent.** The widget → agent expansion is a rectangle-and-span tween inside one canvas, which pattern b cannot do without two copies (+66 MB, +420 ms, two contexts; mobile browsers cap and evict contexts). Render only while a slot intersects the viewport (IntersectionObserver), and stop the animation loop when the tab is hidden.
- **Landing (scroll story): pattern c first, then a.**
  - Show a poster still immediately, then a 300–400 KB video loop of the matching framing. These arrive in about 0.1 s, against 6.5 s for the raw GLB on Fast 4G.
  - Load the GLB in the background, compile shaders hidden, and swap to the live canvas only for beats where she speaks or must react.
  - Use identical camera numbers so the swap is a crossfade of the same picture (swap seamlessness **UNVERIFIED**).
  - If the landing has no live voice, it can stay on pattern c entirely.
- **Never pattern b** for these screens.
- **Ship the GLB gzipped or brotli-compressed:** the host must serve `.glb` with compression; 6.32 → 2.38 MB. Stripping `Didi_reel` and adding meshopt need the asset owner's OK, because the asset folder is read-only for us.

---

## 7. Reduced motion and low-end fallback

- **`prefers-reduced-motion: reduce`** (the app's `lite`):
  - Body is held on idle_listen at a fixed phase, or played at 0.25× (**UNVERIFIED** which reads better).
  - No camera follow, no yaw tweens, no nods. Every framing or rectangle change **snaps**.
  - Keep blinks at a lower rate and keep jaw lip sync: it is functional, showing who is speaking.
  - The landing uses poster stills, not video loops.
- **Low-end detection.** Any one of these triggers the fallback:
  - WebGL context creation fails (`Didi.tsx` already shows her as "heard, not seen").
  - `navigator.deviceMemory ≤ 2`.
  - Median frame time above 25 ms over the first 2 s live.
- **Fallback behaviour:**
  - Switch to pattern c for idle and listening, with the poster image while talking. A still face is acceptable; a stuttering one is not.
  - Cap DPR at 1.25 (DPR 2 added ~0.7 ms/frame here; more on mobile GPUs, **UNVERIFIED**).
  - Never use the full GLB on 2G; show the poster plus the voice.
- **Always:** pause the render loop when no slot is visible or the tab is hidden; dispose on unmount (`Didi.tsx` already does).

---

## 8. Never-do rules (from the diagnosis)

1. **Never ease the projected rectangle to follow scroll or resize.** Snap it every frame; ease only during a deliberate transition. Measured drift: 157 px at a 1500 px/s flick (`42_…`).
2. **Never animate placement and framing on two clocks.** One progress value drives the rectangle, the span and the yaw.
3. **Never put a standing figure in a square or circle crop**, and never `border-radius: 999px` a waist-up shot. Full figure needs W/H ≥ 0.50, 3/4 ≥ 0.74, waist-up 0.75–0.8.
4. **Never crop at a joint or through the hands' range.** Bottom edges are 0.50 (3/4), 0.90 (waist-up), 1.08 (head & shoulders), 1.17 (bust). Never 0.55–0.86 (hands pop in and out), never about 1.00 (elbows).
5. **Never show the full figure below about 300 px tall.** At 96–200 px use the bust: the face is the message.
6. **Never put green, mint or pink behind her**, or in badges next to her. She carries the colour; grounds are #FAFAFA, white, #FDEBDD or the #3A2218 doorway.
7. **Never draw a second, off-model Didi** (SVG clipart, emoji, a stock avatar). Use one character everywhere: a poster still or video of *this* model is the fallback.
8. **Never add CSS breathing, scale pulses or aura rings** on top of the 3D loops, or a mouth loop that ignores the audio.
9. **Never use AgX or IBL-only lighting for her** (skin chroma 40 → 25 or 17). Never use FOV above 28. Never put the camera at hip height for close framings.
10. **Never turn the camera more than 15°** (the dupatta back slit and the braid show).
11. **Never hard-code chrome sizes in clip maths** (`clipTop = 100`). Derive clips from real element rectangles.
12. **Never reveal her before the first frame has rendered.** Compile shaders first; the stall is 250–810 ms. Never render when nothing of her is on screen.
13. **Never load a second copy of the GLB** for a second placement.

---

## 9. Open questions for the user

1. **Landing voice:** does Didi speak live on the landing (forces live 3D there), or are the landing lines pre-recorded (pattern c can carry the whole landing)?
2. **Tone mapping change:** may we switch the app from AgX to ACES ×0.95? It changes every screen, including the Hearth doorway. Please compare `31_tonemap_p3_light_vs_dark.png` first.
3. **Asset optimisation:** may the asset owner strip `Didi_reel` and add meshopt or Draco? And can the deploy host serve `.glb` gzip/brotli? The 6.5 s → ~2.5 s on 4G depends on that.
4. **3/4 meaning:** this guide covers both the knee-up shot (`75_…`) and the 3/4 *turn* toward content (`60_…`, capped at 15°). Which one does the agent-screen design need?
5. **Mobile agent layout:** a stacked head & shoulders card (170×215) above the sources, or a floating bust next to them?
6. **Doorway vs plain ground:** do the new screens keep the Hearth doorway (dark interior, rim k=2.5), or put her on plain #FAFAFA/#FDEBDD plates (k=1)?

## Not verified in this study
- The Next.js anti-reference app was not run (reproduced from its code).
- Lens shift inside the app's shared-canvas `setViewOffset`.
- Gaze and dart behaviour at widget size.
- Reduced-motion body choice.
- Video loop seams, Safari alpha, and the 3D ↔ video swap.
- gzip transfer time (the study server does not compress).
- Any mobile-GPU numbers (all perf is from one Iris Xe laptop).
