# Didi in the app: talking assistant driven by Gemini Live

Didi is a talking AI assistant, not a game character. The GLB supplies the body loops and the face shapes. The app
decides, every frame, what she feels, and moves her mouth with the voice coming from Gemini Live.

## The four layers (what moves what)
| Layer | Source | Drives | Rate |
|---|---|---|---|
| 1 Body loop | `didi_motion.glb` animations `Didi_loop_*` (THREE.AnimationMixer) | all bones + shoulder corrective morphs | the loop, crossfade 0.4 s on state change |
| 2 Expression | `out/expressions.json` recipe for the current emotion | face morphs (brows, eyes, smile/frown) + a small head tilt | ease 250 ms toward the new recipe |
| 3 Lip sync | Gemini Live output audio (16-bit PCM, 24 kHz) through an AnalyserNode | `jawOpen`, `mouthFunnel`, `mouthPucker`, `mouthLowerDown*`, `mouthUpperUp*`, `mouthPress*` | every frame |
| 4 Life | app timers | `eyeBlink*` every 3-5 s, small eye darts every 2-4 s | random |

**Order inside `requestAnimationFrame`:** `mixer.update(dt)` first, then write layers 2-4 into
`morphTargetInfluences`, then add the expression's head tilt to the head bone. (A glTF morph animation channel sets the
whole weights array, so whatever the app writes AFTER the mixer wins. The loops only key the 4 shoulder correctives;
leave those indices alone.)

## Body loops (out/didi_motion.glb)
| Animation | Length | Play when |
|---|---|---|
| `Didi_loop_idle_listen` | 4.0 s | the user is speaking / nobody is |
| `Didi_loop_talk_neutral` | 3.0 s | Didi speaks, emotion neutral |
| `Didi_loop_talk_happy` | 4.0 s | Didi speaks, emotion happy |
| `Didi_loop_talk_sad` | 3.0 s | Didi speaks, emotion sad / sorry / concern |
| `Didi_loop_talk_reassure` | 2.9 s | Didi speaks, emotion reassure / listening |
| `Didi_loop_think` | 3.2 s | waiting for the model's reply / a tool call |
All loops are seamless (last frame == first frame), in place, feet planted, body facing the camera. Play with
`action.setLoop(THREE.LoopRepeat)`; switch with `next.reset().play(); current.crossFadeTo(next, 0.4, false)`.

## Morph targets (same 43 names, same order, on all 12 morph meshes)
Body, Teeth, Tongue, MouthBag, Eye_L/R, Lid_L/R, Brows, Bindi, Kurta, Dupatta. Look indices up by name with
`mesh.morphTargetDictionary[name]` and write the same value to every mesh that has it.
`jawOpen mouthClose mouthFunnel mouthPucker mouthLeft mouthRight mouthSmileLeft/Right mouthFrownLeft/Right
mouthPressLeft/Right mouthUpperUpLeft/Right mouthLowerDownLeft/Right mouthRollLower mouthShrugLower browInnerUp
browDownLeft/Right browOuterUpLeft/Right cheekSquintLeft/Right eyeBlinkLeft/Right eyeSquintLeft/Right
eyeWideLeft/Right eyeLookUpLeft/Right eyeLookDownLeft/Right eyeLookOutLeft eyeLookInRight eyeLookInLeft
eyeLookOutRight` + correctives `shoulderUp_L/R shoulderFwd_L/R` (animation-owned).
expressions.json keys without Left/Right apply to both sides; `head` gives roll/pitch/yaw in degrees.

## Lip sync from Gemini Live audio (no extra service)
Gemini Live returns raw 16-bit PCM at 24 kHz. Convert each chunk to Float32, queue it in an AudioContext
(sampleRate 24000), and connect the playback node to an `AnalyserNode` (fftSize 1024) before the speakers. Each frame:
1. **Loudness -> jaw.** RMS of the time-domain buffer, gated (below ~0.02 = silence) and scaled:
   `jaw = clamp((rms - 0.02) * 6, 0, 0.55)`. Smooth it: attack 40 ms, release 90 ms. Audio is played ~50-100 ms
   after it arrives, so read the analyser on the PLAYING node, not on the incoming chunks.
2. **Spectrum -> mouth shape.** Energy in 200-800 Hz (low) vs 1.5-4 kHz (high):
   low-heavy (o/u) -> `mouthFunnel` / `mouthPucker` up to 0.45; high-heavy (e/i/s) -> `mouthLowerDown*` 0.3 +
   `mouthUpperUp*` 0.2; a sudden drop to silence for 1-2 frames (m/b/p) -> `mouthPress*` 0.4.
3. **Combine with the expression.** Lip sync owns the mouth-opening keys listed above; the expression keeps the smile,
   frown, cheeks, brows and eyes. A happy smile stays on while she talks; sad keeps the frown and `browInnerUp`.
4. **Emphasis.** When the loudness rises sharply after a pause (a new phrase), add `browInnerUp` +0.2 for ~0.5 s and
   a 3 deg head nod. This is what the preview reel does; it is most of what makes talking look alive.
If you want proper visemes later, swap step 2 for a viseme library that reads an audio stream; the morph names
above stay the same.

## Choosing the emotion
Give the Live session a tool, e.g. `set_emotion(name: "neutral"|"happy"|"sad"|"reassure"|"think"|"concern"|
"worried"|"sorry"|"listening")`, and tell the model in the system instruction to call it at the start of each reply.
The app maps it to an expressions.json recipe (face) and a loop (body):
happy -> talk_happy, sad/sorry/concern/worried -> talk_sad, reassure/listening -> talk_reassure,
neutral -> talk_neutral, think -> think (while waiting). Listening state (user talking) -> idle_listen + `listening`.

## Files
- `out/didi.glb` model only (no animations). `out/didi_motion.glb` model + the 6 loops (+ `Didi_reel` preview).
- `out/expressions.json` face recipes. `anim/reel/didi_emotion_reel.mp4` how the layers look together (the reel's
  mouth is simulated; in the app it comes from the voice).
- Rebuild: `anim/rebuild.sh`, then `python3 anim/export_motion.py Didi_loop_,Didi_reel`.
