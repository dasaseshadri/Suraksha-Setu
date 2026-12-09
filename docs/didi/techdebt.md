# TECHDEBT — ranked by severity (Phase 4 final, Rain build, 2026-12-08; Tier B section at the end)

## High
1. **Age read: improved in Phase 1.5 and Tier B (head 0.87 / eyes 0.88), not fully solved.** Now 6.0 heads, smaller eyes, oval jaw, longer neck, bust. Still stylized-young next to the sheet (eyes remain large by design). Further levers in ADULT (build_rain.py): eye_scale 0.94 -> 0.90, head_scale 0.92 -> 0.88.
1b. **Morph contract is now 43 names** (39 ARKit + 4 shoulder correctives, Rahul approved). Any capture->morph mapping in the app must ignore the 4 correctives (they are driven from bone angles).
2. **STYLE_GAIN baked into the keys** (build_rain.py; Tier B lowered smile / upperUp / cheekSquint to 1.3). Live ARKit capture would over-drive frown/brows by up to 1.8x. Divide by the table if the app retargets capture.
3. **mouthClose alone looks wrong** (lower lip pushes up into the upper lip). It is only meaningful with jawOpen (ARKit convention), but the shape sheet shows it alone.
4. ~~No morph normals in the GLB~~ (morph normals are on since Phase 4, see 9f). Toon shading may not follow smile/blink deformation; turning them on costs ~1-2 MB.

## Medium
5. ~~Two-shoulder dupatta~~ replaced in Tier B by the one-shoulder pallu (see Tier B). Old note: **Dupatta is procedural, no sim.** Now one continuous sheet with a pleated cowl (Phase 1.5), but the gather on each upper chest shows a small twisted fold, and the back panels hang like boards when the spine bends (stress d bend_fwd).
6. ~~Braid lobes clip the kurta collar~~ Tier B: 3-strand braid, neck_01 weights over the collar, +8 mm clearance; rest 24 -> 3 verts within 2 mm (worst -0.1 mm), chin up 15: 45 -> 11 (-4.0 mm). Old note: **Braid lobes clip the kurta collar** (29 face pairs at rest) and the gather knot sits inside the back of the head (hidden). No sway bones (stretch goal).
7. ~~Blink ray test 12 verts~~ fixed in Phase 1.5 (0 verts).
8. ~~Hair silhouette is a smooth shell~~ Tier B: 12 locks + under-cap. Old note: **Hair silhouette is a smooth shell**; front/sides are boxy compared with the sheet's soft volume. Clumps are subtle grooves only.
9. ~~Kurta stops at the waist~~ full length since Phase 1.5b. Salwar + sandals added in Phase 3. The skirt is skinned 50 % pelvis: the thigh pokes through the front panel in a high leg lift (stress d leg_lift); fine for a standing/sitting avatar.
9b. **Head budget is tight: 14,882 / 15,000.** Any new head geometry (e.g. hair strands, jhumka earrings) must pay for itself: cheapest saving is the crown band (480 tris) or eyes 28x14 -> 24x12.
10. **Body weights are heat weights + the finger fix**, not hand-painted. Checked: shoulder raise 90, forward 90, elbow 120, wrist 60, fist, spread (stress/d_arms.png). Not checked: shoulder above 90° (arms overhead), thumb opposition, wrist twist.
10b. ~~Finger weights procedural~~ hand + lower forearm now use Rain's hand-painted weights (Phase 2c, hybrid). Remaining: the test fist's thumb hangs down in the thumb-side view (the test pose, not the weights; the app's own fist pose decides). `assets/rain_weights.json` is tied to Rain_Body vertex indices: if the body topology ever changes, re-run scripts/rain_weight_transfer.py.
10a. **Shoulder needs the app to drive `upperarm_half_*`** (half the upper arm rotation, slerp 0.5). Undriven it still deforms, but loses the arc (shoulder top flattens above 90°). Phase 2e added corrective shapes (shoulderUp/Fwd) that the app must drive too (app_drive.py). Not covered: arm back + up (reaching behind the head) and across-the-body above 90°.
10c. **Wrist twist needs the app to drive `lowerarm_twist_01_*`** (0.6 x hand twist). Undriven, a 70° hand twist still pinches the wrist. At -70° a small notch remains even when driven (the hand bone axis is offset from the forearm axis).
10d. ~~Dupatta cowl pinch~~ (gone with the cowl in Tier B). Old note: **Dupatta cowl pinch.** Where the cowl gathers off each shoulder the strap's columns cross (inner edge ends outside) -> a small twisted fold in front of the armpit, visible in side views and back 40 / elbow 140. Fix = rebuild the gather so columns keep their order AND re-derive the cowl's chest projection together (two partial attempts in Phase 4 made it worse). Also:  improved in Phase 2c (narrower shoulder panel, bridged front, 45 % upperarm on the shoulder cap). Still: a small pinched fold where each panel gathers into the cowl (side view), and the back panels show a dark slit at their outer edge near the armpit. Phase 4: sway bones.

9c. ~~Kurta front panel vs thighs~~ fixed in Phase 4 (front panel 80 % thighs). **Salwar is rigid per bone segment** (analytic weights, no cloth sim): in sit/squat the knee looks stiff-tubular and the seat does not stretch; the kurta front panel still lets the thigh through in leg lift / sit (stress d_body_poses). Phase 4 candidates: kurta skirt front/back panels weighted partly to the thighs; salwar seat weights spread to pelvis.
9d. **Triangle budget: 52,860 / 60,000** (unchanged in Phase 4) (salwar 5,120, sandals 784). Room for ~7k more (sway bones cost none).
9e. Sandal sole is a convex hull: the arch side is filled (flat-sole look, matches the sheet), no toe-separation groove. Straps are not separate UV-textured; flat colour only.

9f. **GLB 5.92 MB** since morph normals (was 2.65). If load time matters more than crease shading, set export_morph_normal=False in export_glb.py (Three.js then lights morphs with rest normals).
9g. Sway bones need an app-side spring to do anything; tuning (stiffness/damping per chain) is untested here.

9h. **Animation/lighting pass (2026-12-08, anim/REPORT.md).** GLB weights changed: kurta skirt front panel 100 % thighs below z 0.66, back panel 70 %; salwar weights copied from the skin, and under the kurta from the kurta (layering). Still open: salwar shows through the kurta at the side slits/back in deep sit/squat (31/50 verts), body penetrations in sit/squat (138/230 verts), sit/squat arms reach forward, key:fill 4.2 (target ≤4), rubric 81.5/100 after the 4-round cap. Full list in anim/REPORT.md.

## Low
11. Hair rim (5 mm inward lip at the hairline) intersects the skin on ~113 face pairs; never visible.
12. Studs sit half inside the earlobes by design.
13. `Root` bone is in the skin with no weights (same as the MPFB rig).
14. Verification renders use Workbench, not the app's toon shader.
15. Rain head UV tile was packed into a quarter of T_Skin (1024 px effective). Fine for flat colour + lips.
16. Phase-1 MPFB scripts (build_phase1.py) are kept for history only; build_rain.py is the build.

## 2026-12-08 hair + mocap + emotion pass
- **Face rig bug fixed (was silent):** bone heat gave the lips 12-32 % neck_01, so any head turn relative to the neck slid the lips off the teeth and opened a hole at the mouth corner. Mocap head motion exposed it. build_rain.py face_rigid_weights() now makes everything above the jaw line head-rigid. Hand-keyed actions never turned the head enough to show it.
- **mocap.py retargets CMU BVH only so far.** The Mixamo FBX path (load_fbx_clip) is written but untested until Rahul's files arrive.
- **rigmath.py duplicates the maths in actions.py** (copied, not shared). Move actions.py onto rigmath.py next time it is touched.
- **Mocap leg IK** uses actions.py's pitch/roll thigh parameterisation, so the actor's knee direction (toe-out/knee-in) is not carried over; foot orientation is.
- **Fingers are procedural** (a relaxed curl that breathes). CMU has no finger data; Mixamo does, and should replace it.
- **Talking mouth is synthetic** (random syllables from 6 shapes, plus brow/nod emphasis). The app should drive visemes from the voice; the reel only proves the face can talk in every emotion.
- **Cloth on big mocap gestures:** kurta/dupatta still intersect the arms and body in the walk clips and wide arm swings (see anim/qa_mocap.json). Same root cause as the sit/squat item: skinning-only cloth.
- **Assistant reel feet are fixed** (feet: "fixed"): the actor's steps become weight shifts. That suits a talking avatar; for walking, use the Didi_mc_walk_* actions.

## 2026-12-08 assistant loops (Rahul: "a cute AI assistant which expresses while speaking", voice from Gemini Live)
- **Fixed: shrugged shoulders in every mocap clip.** Aligning Didi's down-sloping clavicle onto CMU's rising one put the
  shoulder joints 7-9 cm ABOVE the neck base. Clavicles now take only the actor's rotation delta, half of it (CLAV_KEEP).
  Shoulders sit 6-11 cm below the neck base, as at rest.
- **Fixed: mathutils Quaternion.slerp takes the long path** when the two quaternions have opposite signs (170 deg came
  out as 275 deg). All slerps go through qslerp() (rigmath/actions/mocap); app_drive/build_rain flip the sign.
- **Fixed: mathutils 4D Vector.normalize() only normalises xyz**, which wrecked the quaternion mean in damp_energy and
  spun the arms (84 deg in one frame). Mean is now numpy.
- **Loops are body-only on purpose.** Face = expressions.json + live lip sync in the app (APP_INTEGRATION.md). The reel
  bakes a simulated face only to preview the combination.
- Loop seams: pose identical; velocity changes at the seam are in the range of ordinary frame-to-frame changes except
  talk_happy (50 mm/f vs 59 median speed) and talk_reassure (36 vs 24); a longer blend (needs a longer source clip) would
  smooth them.
- Walk clips removed from the motion set (not a game asset); the hand-keyed Didi_walk etc. stay in didi_anim.blend.

## 2026-12-08 Tier B ("hair looks plastic, clothes too, find an alternative to the dupatta, fix all the wrongs")
Fixed (with the check that shows it):
- **B0 frozen loops (was silent, worst bug of Tier A):** out/didi.blend leaves pose bones in Euler XYZ and the actions key
  rotation_quaternion, which Blender ignores on Euler bones, so every exported loop moved only the pelvis and morphs.
  anim/export_motion.py sets the bones to QUATERNION before export. Now 53 bones rotate in each of the 6 loops.
- **Loops export only** (`Didi_loop_`): with the reel the motion GLB passes 7 MB. Corrective weight tracks are put on the
  3 meshes whose correctives are non-zero (Body, Kurta, Dupatta): 9 fewer mixer tracks; file size is the same because the
  exporter already shared the accessor.
- **Hands inside the kurta (talk_sad hand on hip, think thumb), two causes:** (1) the actor's waist is narrower than the
  kurta: mocap.py `hand_clearance()` poses the rig, tests the finger joints against the DEFORMED kurta (parity of a
  horizontal ray) and turns the arm out by the smallest angle, smoothed over time (max 16 deg, sad left; 24 deg idle
  right); (2) the app's Tier A arm relax dropped bent arms too: look.ts now relaxes only a hanging arm (elbow < 20-45
  deg). web/tools/hands2.py: 0 joints inside in all 6 loops (was sad 25, think 14). The old radial metric (hands.py)
  misreads hands beside a flared panel; keep hands2.py.
- **Skin** #EB9C77 -> #C98A63, AO baked in (T_Skin 1024 JPEG). Lit forehead in the app #CD8957 (exposure 0.64 -> 0.49).
- **Blotchy face:** T_Skin was always flat; the islands came from the 4-texel NEAREST toon ramp quantising the
  low-poly Lambert term. look.ts uses a 256-texel ramp with soft hand-overs for skin and cloth (hair keeps the hard one).
- **Palette baked at source** (B5): kurta #D9822B, pallu #7A1420, salwar #EFE3D0, trims/tie #C99A3E; the look.ts
  recolour is deleted. Trims are painted into T_Kurta, so the kurta is one material (one primitive).
- **UVs:** kurta (Smart UV Project, the old UVs ran 0-1.9), salwar (cylindrical per leg), pallu (u across, v along),
  hair and braid (u across a lock / around a strand, v along it).

Open, ranked:
1. **Intermittent exploded mesh in the demo page (seen twice in ~25 page loads, not reproduced in 6 dedicated loads).**
   Both times right after the GLB in public/ was replaced while Vite was running; the whole face/hair turned into huge
   triangles for that page load only. Suspect a stale or partially served GLB, not the asset (the same file renders
   fine on reload; verify_glb passes). Do not swap the GLB under a running dev server before a demo; reload after.
2. **Pallu is skinned, not simulated.** Forward bend 20 deg: 56 pallu verts within 2 mm of / under the kurta and the back
   fall swings off the body like a board (out/stress/drape_stress.png). Arm 40 deg raise/back: 18-19 verts. The
   dupatta_r_* bones now drive the FRONT fall (name kept for the 64-bone contract); mocap swings it with the opposite
   sign of the back fall.
3. **Hair locks show small flaps where an under-lock tip pokes out at the temples, and the parting is a narrow groove
   with the sindoor inside it** (front view). Lock count / overlap are constants at the top of the hair section.
4. **Braid sways into the back:** braid_01 +12 deg (about its X) puts 154 verts up to 18.6 mm into the kurta
   (tools/check_braid_collar.py). The loops' spring keeps the braid swinging back, but an app spring could do this.
5. **Cloth AO is baked in the rest pose** at 3 cm range (folds, collar contact) with the moving parts hidden; it does
   not follow arm motion. Kurta Smart-UV islands vary in orientation, so the faint slub streaks change direction across
   seams (not visible at app sizes).
6. **GLB 6.93 MB of 7** (motion, loops only). Next cut if needed: export_frame_step 2 for the loops (~0.4 MB) or
   morph normals off (~1.4 MB, loses crease shading).
7. **Production Didi.tsx still uses the GLB's standard materials** (the toon look is only in the demo page); it now
   gets the baked palette and AO, and holds the first loop frame under prefers-reduced-motion (Tier B).
8. Hand-keyed walk preview IK error 83.9 mm (actions.py, not shipped since the walks were removed).

STYLE_GAIN change (B4) and the expressions.json re-tune (weights scaled by old/new gain, Tier A look kept):
| family | gain was | gain now | factor on expressions.json | entries changed |
|---|---|---|---|---|
| mouthSmile | 1.8 | 1.3 | x1.385 | neutral 0.06->0.083, happy 0.42->0.582, reassure 0.30->0.415, listening 0.15->0.208 |
| cheekSquint | 1.5 | 1.3 | x1.154 | happy 0.30->0.346, reassure 0.18->0.208 |
| mouthUpperUp | 1.4 | 1.3 | x1.077 | none in recipes; face.ts lip-sync 0.20 -> 0.215 |

B4 head/eye scale: head 0.89 -> 0.87, eyes 0.91 -> 0.88 kept (app shots side by side: smaller head and eyes read older;
6.19 -> 6.31 heads). Face landmarks in look.ts re-measured (nose z 0.073 -> 0.070, lip front 0.063 -> 0.060).
