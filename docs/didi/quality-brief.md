# Brief: raise the visual quality of the 3D avatar "Didi" (three tiers)

You are improving a 3D character that looks unfinished. Do the work in tier order: **A, then B, then C**. Each tier has its own scope, files, steps and acceptance checks.

- Stop at the end of each tier and report what you did, with before/after screenshots.
- Do not start the next tier until the user says so.
- Tier C is an **evaluation**, not a replacement. Nothing in it touches the production model.

---

## 0. Context

**The product.** *Suraksha Saathi* is a hackathon prototype for rural Telugu-speaking families. They show it a government insurance paper (crop, health or life cover) and **Didi**, a 3D elder-sister character, explains it aloud in Telugu.

- She speaks through Gemini Live audio; her mouth follows the audio level.
- Her face shows one of these emotions: neutral, happy, reassure, think, concern, worried, sorry, listening.
- She must read as a warm, trustworthy, adult Telugu woman. Never as a toy, a cartoon child or a salesperson.

**The model.** It is a GLB built by a Blender Python pipeline on Blender Studio's "Rain" base mesh (CC-BY). It contains:

- **Clothing:** salwar kameez (kurta, salwar, dupatta), braid, bindi, sindoor, ear studs, bangles, sandals.
- **Bones:** 64 deform bones. These are the MPFB `game_engine` names, plus `upperarm_half_l/r`, `lowerarm_twist_01_l/r`, and the sway bones `braid_01..03` and `dupatta_l/r_01..02`.
- **Face shapes:** 43 morph targets (39 ARKit plus `shoulderUp_L/R` and `shoulderFwd_L/R`), with the same names and order on all 12 morph meshes.
- **Animations:** 7 clips. `Didi_loop_idle_listen`, `Didi_loop_talk_happy`, `Didi_loop_talk_neutral`, `Didi_loop_talk_reassure`, `Didi_loop_talk_sad` and `Didi_loop_think` are body-only loops; `Didi_reel` is a preview reel.
- **Materials:** 15, all `MeshStandardMaterial` after loading, all roughness 0.8. Only `M_Skin` and `M_Eye` have textures; everything else is a flat colour.
- **File size:** 6.2 MB, including morph normals.

**Paths.** All paths are under `C:\Users\bolis\OneDrive\Desktop\sample\`.

| What | Path |
|---|---|
| Web app (Vite + React 19 + TS + three.js 0.187) | `didi-ui-practice/` |
| Demo renderer (one fullscreen canvas, scissored into a `[data-didi-slot]` element) | `didi-ui-practice/src/demo/DemoDidi.tsx` |
| Face driver (`createFace`: expressions, blink, lip sync from audio levels) | `didi-ui-practice/src/didi/face.ts` |
| Expression recipes | `didi-ui-practice/public/assets/didi/expressions.json` |
| Model the app loads | `didi-ui-practice/public/assets/didi/didi_motion.glb` |
| Blender pipeline | `didi_update_20261208b/` |
| Pipeline rules: **read first** | `didi_update_20261208b/CLAUDE.md` |
| Known defects, ranked | `didi_update_20261208b/TECHDEBT.md` |
| Rules the web app must follow | `didi_update_20261208b/APP_INTEGRATION.md` |
| The build | `didi_update_20261208b/scripts/build_rain.py`, `scripts/rain_dress.py`, `scripts/export_glb.py` |
| Animation export | `didi_update_20261208b/anim/export_motion.py` |
| Current-state renders | `didi-ui-practice/shots/didi-audit/sheet.png` |
| Presentation study (framing, lights, camera) | `didi-3d-presentation.md` |

**Dev servers.**
- Vite: `http://127.0.0.1:5192/demo.html`. Routes are `#/` (landing), `#/home` and `#/didi?q=covered`.
- Typecheck with `npx tsc -b` from `didi-ui-practice/`.

**Visual world the character must sit in.** The UI is a Pochampally pattu saree:
- saffron `#F26822` body;
- deep maroon `#6A0A0E` panels behind Didi;
- gold zari `#E2AE4A` lines;
- stepped-diamond ikat rows.

Didi is shown on dark maroon panels, so rim light matters.

## 1. Observed defects (worst first)

1. **Grin too wide.**
   - `happy` = `mouthSmile 0.85 + mouthUpperUp 0.45 + jawOpen 0.12 + cheekSquint 0.5`.
   - The shapes already carry `STYLE_GAIN` up to 1.8× (in `build_rain.py`).
   - Result: a toothy grin even at rest that reads eager or odd, not warm. `neutral` (`mouthSmile 0.15`) still shows teeth.
2. **Plastic surfaces.** Flat colours at uniform roughness, no fabric texture, no surface detail, no soft shadowing. Skin, cloth and hair look like the same clay. The asset was designed to be toon-shaded in the app, but the app never did it.
3. **Helmet hair.** A smooth shell with no strands; the front and sides are boxy (TECHDEBT #8).
4. **Stiff A-pose.** In full-length framing the arms stay roughly 30° out from the body, so she reads as a mannequin.
5. **Dupatta like backpack straps.** The panels over the shoulders read as straps and pinch where they gather (TECHDEBT #10d, "worst remaining visual").
6. **Toy palette.** The neon green kurta (`M_Kurta` ≈ `#7BB741`) and hot pink (`M_Pink`/`M_Dupatta`) clash with the maroon and saffron world.

## 2. Rules for every tier (non-negotiable)

**Evidence**
- Never claim something passes without running its check and showing the output.
- Report failures verbatim.
- **Before/after screenshots** are required for every visual change. Use the same camera, lights and frame for both, at these framings: head front, head at yaw −15°, waist at yaw −10°, full length. Use the slot spans in `DemoDidi.tsx` (`head`, `bust`, `waist`, `knee`, `full`).

**Model and pipeline**
- **Do not hand-model the face from scratch using bpy primitives.**
- **Do not rewrite the pipeline for elegance.** Make it work and log new debt in `TECHDEBT.md`.

**Licences and dependencies**
- **Do not use any asset whose licence forbids this use.** List every new asset with its source and licence in `didi-ui-practice/ASSETS.md`, and in `didi_update_20261208b/ASSETS.md` for model-side assets.
- **No new npm dependency** without a one-line justification. three.js addons (`three/addons/...`) are already available.

**Contracts that must not break**
- The 43 morph names and their order.
- The 64 bone names.
- The 6 loop names.
- The `expressions.json` schema.
- The `upperarm_half_*`, twist and corrective-morph driving described in `APP_INTEGRATION.md`.

**Performance**
- The target is a mid-range Android phone.
- No full-screen post-processing passes (no SSAO, no bloom).
- Keep draw calls about the same as now.
- The GLB must stay ≤ 7 MB unless the user approves more.

**Accessibility**
- Respect `prefers-reduced-motion`: nothing new may add motion when it is set.

**Git**
- No commits unless the user asks.
- Never add an AI as co-author or contributor in commits or PRs.
- Never put keys or `.env` contents in any file.

---

## Tier A: app-side fixes, no model rebuild (target 2–3 h)

**Scope.** Only `didi-ui-practice/src/demo/DemoDidi.tsx`, `didi-ui-practice/src/didi/face.ts`, `didi-ui-practice/public/assets/didi/expressions.json`, and new files under `didi-ui-practice/src/didi/` (for example `look.ts`) or `didi-ui-practice/public/assets/didi/` (small textures). Do not touch the GLB or the Blender folder.

**Goal.** The same model reads as an illustrated, warm adult woman instead of a plastic figure.

### A1. Toon shading with an ink outline (`src/didi/look.ts`)

**Replace the materials.** After the GLB loads, traverse the model and replace each `MeshStandardMaterial` with a `MeshToonMaterial`.
- Keep the original `map` and `color`.
- Keep `skinning` and `morphTargets`/`morphNormals` working. In three r187 these are automatic for `SkinnedMesh` with morph attributes; verify that blinking and smiling still deform the shading.
- Share one `gradientMap`: a 4-step `DataTexture` with `NearestFilter`.
  - Skin and cloth steps: about 0.35 / 0.62 / 0.85 / 1.0.
  - Hair gets a 3-step map with a tighter top band, so it shows one crisp highlight band.

**Skin warmth.**
- Shadow tones must stay warm, not grey.
- Add a slight cheek and nose warmth via `onBeforeCompile`, or by tinting the skin texture in a canvas pass.
- Check the result against the skin swatch `#EB9C77`.

**Ink outline: inverted hull.**
- For `Body`, `Hair`, `Braid`, `Kurta`, `Salwar`, `Dupatta`, add a second mesh that shares the same geometry, skeleton and morphs.
- Use a `MeshBasicMaterial` with `side: BackSide` and colour about `#2A1206`, pushed out along the normal in the vertex shader via `onBeforeCompile`.
- Width about 1.2 mm in world space, scaled with camera distance so it stays about 1.5 px on screen.
- No outline on the eyes, teeth, tongue or `MouthBag`. The face outline must not draw inside the mouth.

**Rim light.**
- Keep the study's rim lights, but make them a toon rim: a hard-edged Fresnel term added in `onBeforeCompile`, coloured `#FFE8D0`.
- Strength follows the slot's `data-k`: k = 2.5 on dark grounds.

**Check:** no z-fighting between the outline and the body at any of the 6 loops. Look at the armpits, the dupatta edge and the braid.

### A2. Calmer expressions (`expressions.json`)

Divide the smile family by about 2 and remove teeth at rest.

| Recipe | Change |
|---|---|
| `neutral` | `mouthSmile` 0.06; no `mouthUpperUp`; lips closed |
| `happy` | `mouthSmile` 0.42, `cheekSquint` 0.3, `eyeSquint` 0.15, `mouthUpperUp` 0, `jawOpen` 0, keep the head roll |
| `reassure` | `mouthSmile` 0.3, keep `browInnerUp` |

- Check `think`, `concern`, `worried`, `sorry` and `listening` for the same over-drive (brows and frown also carry 1.7–1.8×). Bring each to a level where the emotion is readable but not theatrical.
- Lip sync still opens the mouth while talking; teeth may show then, but not at rest.

**Check:** render each of the 8 recipes at rest (not talking) at head framing and put them on one sheet, `shots/didi-tierA/expressions.png`. **No teeth visible at rest in any recipe.**

### A3. Relaxed arms

- After `mixer.update()` each frame, apply an additive local rotation to `upperarm_l` and `upperarm_r` that brings the arms down about 22–26° toward the body.
- Then re-run the existing `upperarm_half_*` slerp(0.5) and the corrective-morph drive in that order (`APP_INTEGRATION.md`), so the shoulders don't flatten.
- Check that the hands do not pass through the kurta in any loop. If they do, reduce the angle until they don't.

**Check:** full-length screenshot at rest and at the most extreme frame of each loop; no hand-into-hip intersection.

### A4. Palette and fabric

Recolour the materials in code. Keep the original values in a table so the change is reversible.

| Material | New colour |
|---|---|
| `M_Kurta` | deep turmeric saffron, about `#D9822B` |
| `M_Dupatta` / `M_Pink` | maroon, about `#7A1420` |
| `M_PinkLight` (trims) | gold, about `#C99A3E` |
| `M_Salwar` (if separate) or the salwar's material | ivory, about `#EFE3D0` |

- She must still separate from the `#6A0A0E` maroon background: the dupatta needs the rim light and outline to hold its edge. If it disappears, shift the dupatta toward a brighter red, about `#9F1820`.

**Fabric texture.**
- Add a small tileable cotton-weave **detail texture** (≤ 256 px, authored procedurally on a canvas, no download needed), multiplied at low strength (about 0.12) onto kurta, salwar and dupatta.
- Add an **ikat border band** along the dupatta's long edges: a stepped-diamond strip in gold and saffron.
- If the dupatta UVs make a clean border impossible, skip the border and log it as debt. Do not distort it.

### A5. Soft contact shading

- Add a cheap shadow under the chin and arms: a low-strength darkening in the toon shader near the neck below the jaw (use the `head` bone position), or a blurred dark decal under the chin.
- No shadow maps on the character (the phone budget).
- Keep the existing floor contact shadow for full framing.

### Tier A acceptance

- `npx tsc -b` exits 0 (show the output).
- **Screenshots:** before/after pairs in `didi-ui-practice/shots/didi-tierA/` at head 0°, head −15°, waist −10° and full length, on the maroon ground; plus `expressions.png`.
- **Frame time:** in Chrome DevTools Performance on a 1440×900 page with Didi on screen, report the average frame time before and after. Tier A must not add more than 2 ms. Say plainly that headless or software-GL numbers are not representative if that is all you have.
- **Draw calls:** report `renderer.info.render.calls` before and after. The outline roughly doubles calls for 6 meshes; that is acceptable, but say the number.
- **Reduced motion:** with `prefers-reduced-motion`, nothing new moves.
- Write a short report: what changed, the numbers, what is still wrong (expect: hair shape, dupatta pinch).

---

## Tier B: model-side fixes in the Blender pipeline (target ½–1 day)

**Scope.** `didi_update_20261208b/` only: `scripts/build_rain.py`, `scripts/rain_dress.py`, `scripts/export_glb.py`, `anim/export_motion.py`, plus new textures under `out/textures/`. Read `CLAUDE.md` there first and use its rebuild and verify commands. Then copy the new `didi_motion.glb` and `expressions.json` into `didi-ui-practice/public/assets/didi/`, keeping the old ones as `*.prev.glb` so the change can be rolled back.

**Budgets.**
- Head: 14,882 of 15,000 triangles used.
- Whole model: 52,860 of 60,000 triangles used.
- New head geometry must pay for itself. The cheapest savings are the crown band (480 triangles) or reducing the eyes from 28×14 to 24×12.

### B1. Hair (the main reason for this tier)

**Replace the smooth hair shell** with sculpted clumps:
- 8–14 large locks following the parting and swept back into the braid;
- each lock a closed, slightly flattened tube or ribbon, so there are no single-sided cards to sort for transparency;
- a soft, uneven hairline instead of the current 5 mm lip.

**Texture.**
- Author a **strand albedo texture** (dark brown `#4C342F` base with lighter strand streaks) mapped along each lock's length, plus a matching hair gradient for the app's toon ramp.
- Optional: a flow map for an anisotropic highlight band. If it isn't done, the app's 3-step hair ramp from A1 carries the highlight.

**Braid and parting.**
- Rebuild the braid as three interleaved strands with a tie (`#F4718D`, or the A4 gold).
- Fix the braid clipping the kurta collar (TECHDEBT #6).
- Keep `braid_01..03` weighting.
- The sindoor line must still sit in the parting.

**Check:** a head turnaround (`tools/render_head.py`) before and after; silhouette at front, 3/4 and side. The front and sides must no longer read as a box.

### B2. Dupatta shoulder gather (TECHDEBT #10d)

- Rebuild the gather so the strap columns keep their order (no crossing). Re-derive the cowl's chest projection **at the same time**: the notes say two partial attempts made it worse.
- The panels over the shoulders should drape and narrow as cloth does, not sit flat like straps.
- Keep the `dupatta_l/r_01..02` sway bones.

**Check:** `render_stress.py` side views and back views at 40° and at elbow 140°; no twisted fold in front of the armpit and no dark slit at the back panels.

### B3. Baked shading detail

- Bake an **ambient occlusion** map for the body and clothes (chin and neck, under the dupatta cowl, armpits, kurta folds, between fingers) into a texture. Multiply it in the app's toon material (A1 reads it if present).
- Bake a **cloth fold normal or cavity detail** for the kurta and dupatta at ≤ 1024 px.
- Keep the total GLB ≤ 7 MB; use JPEG or WebP for non-alpha maps if `export_glb.py` allows.

### B4. Adult read and expression gain (TECHDEBT #1, #2)

- Current `ADULT`: `head_scale 0.89`, `eye_scale 0.91`. Try `head_scale 0.87`, `eye_scale 0.88`. Render a front and 3/4 comparison and keep whichever reads more clearly as an adult woman, not a teenager.
- Reduce `STYLE_GAIN` for `mouthSmile`, `mouthUpperUp` and `cheekSquint` from 1.8 to about 1.3.
- If you change `STYLE_GAIN`, re-tune `expressions.json` so the A2 look is preserved, and note the new table in `TECHDEBT.md`.

### B5. Palette at the source

- Bake the A4 colours into the materials, so the app recolour from A4 can be removed; delete it from `look.ts` in the same change.
- Kurta, salwar and dupatta get **UV-mapped textures** (the weave plus the dupatta ikat border) instead of flat colours.

### Tier B acceptance

- `python scripts/verify_glb.py out/didi.glb` exits 0 (show the output).
- `roundtrip_check.py` passes.
- 43 morph names and order unchanged; 64 bones unchanged; 6 loops re-exported and playing.
- Triangle counts reported: head and total, both within budget.
- GLB size reported.
- **Screenshots in the app** (not only Blender Workbench renders, which are not the app's shader): before/after in `didi-ui-practice/shots/didi-tierB/` at the same 4 framings, plus the expression sheet.
- `TECHDEBT.md` updated: close what was fixed, add what was found.

---

## Tier C: evaluate a VRoid Studio base (target 2–3 h; a spike, not a migration)

**Why it's on the list.** VRoid Studio (free, from pixiv) produces anime-leaning characters with:
- high-quality hair (hair cards with physics);
- a toon shader (MToon);
- built-in blendshapes for visemes (A I U E O) and expressions.

It exports **VRM**, a glTF-based format loaded by `@pixiv/three-vrm`.

**The trade-off.** The look becomes anime-styled, and the current ARKit expression set, the 6 mocap loops and the shoulder/twist driving would all have to be redone or retargeted.

**Scope.**
- A throwaway page `didi-ui-practice/vrm-spike.html` plus `src/spike/vrm.ts`. Nothing in `src/demo/` or `src/didi/` changes.
- `@pixiv/three-vrm` is allowed **for the spike only**. Justification: it is the reference loader for VRM's humanoid bones, MToon materials and expressions; a hand-rolled loader would take longer than the spike itself.

**Steps.**
1. **The user, not you, creates the character in VRoid Studio** (it is a desktop GUI app you cannot operate):
   - adult Telugu woman, warm brown skin about `#C98A63`;
   - long black braid, centre parting;
   - kurta in saffron, dupatta in maroon;
   - small bindi.

   They export `didi_vroid.vrm` into `didi-ui-practice/public/assets/spike/`. Ask for this file and **wait**. Do not fabricate or download a substitute character. While waiting, build the page against VRoid's free sample model only if the user provides it.
2. Load it with `VRMLoaderPlugin`. Put it in the same maroon slot, camera spans and light rig as `DemoDidi.tsx`.
3. **Map our state to VRM:**
   - the audio-level lip sync drives the `aa`/`ih`/`ou`/`ee`/`oh` expressions;
   - our 8 emotions map to VRM `happy`/`relaxed`/`sad`/`surprised`/`neutral` with weights, plus blink;
   - spring bones on for the hair and braid.
4. **Body motion:** an idle with breathing plus a slight sway, via procedural humanoid bone rotation. Do not retarget the mocap loops in this spike; note how hard it would be.
5. Render the same 4 framings and an 8-emotion sheet into `didi-ui-practice/shots/didi-tierC/`.

**Tier C report (a decision memo, not a merge).** Compare current Didi with tier A + B against the VRoid spike, side by side at the same framings, on:
- warmth and trust (does she read as an elder sister?);
- cultural fit (clothing, features: does the anime style help or hurt for this audience?);
- face expressiveness while talking;
- hair quality;
- file size and frame time;
- **migration cost**: expression mapping, loops (VRM animation or Mixamo retarget), the `APP_INTEGRATION` contracts, and Gemini Live lip sync.

End with a recommendation (keep the current model, or migrate to the VRoid base), the reasons, and an hour estimate for migration. Add the VRoid licence terms that apply to a user-made model to `ASSETS.md` if the spike is kept.

---

## Reporting format, after each tier

1. What changed (files, one line each).
2. The checks you ran, with their real output.
3. Before/after screenshot paths.
4. Numbers: frame time, draw calls, triangles, GLB size, as applicable.
5. What is still wrong, ranked.
6. What you did **not** do and why.
