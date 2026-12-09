# ASSETS (didi-ui-practice)

| Asset | Source | Licence | Used as |
|---|---|---|---|
| Anek Telugu (variable, wdth 75–125, wght 100–800) | @fontsource-variable/anek-telugu, EkType | OFL-1.1 | demo display face (headings, brand) |
| Noto Sans Telugu (variable) | @fontsource-variable/noto-sans-telugu, Google | OFL-1.1 | body text |
| Noto Sans (variable) | @fontsource-variable/noto-sans, Google | OFL-1.1 | English text, numerals |
| Lucide icons | lucide-react | ISC | all icons |
| Ikat row motif | authored inline SVG in `frontend/src/styles/app.css` (`--ikat`) | own work | ornament band |
| Didi body mesh: "Body Female - Stylized" (Human Base Meshes v1.4.1) | Blender Studio / Blender Foundation | CC0 (credit: Blender Studio) | `public/assets/didi/didi_motion.glb` body |
| Hand + forearm skin weights, transferred from the Rain rig v3 | Rain Rig © Blender Foundation \| studio.blender.org | CC-BY 4.0 (this line is the required credit) | weights in the GLB; no Rain geometry, bones or controls ship |
| Eyes, teeth, tongue, brows, lashes, face shapes (faceunits01) | MPFB system assets (faceunits01 by Mika Suominen) | CC0 | GLB face parts and morph targets |
| Hair, braid, clothes, jewellery, rig, expressions | built procedurally for this project (`didi_update_20261208b` build scripts) | own work | GLB |
| Voice clips | `public/assets/voice/`, made with edge-tts (Microsoft neural voice te-IN-ShrutiNeural) | **terms unchecked**: demo only, replace before any public release | Didi's scripted Telugu lines (fallback when Live is off) |
| Cotton weave detail (128 px, tileable) | authored procedurally on a canvas in `frontend/src/didi/look.ts` (`weaveTexture`) | own work | cloth detail at 0.12 strength |
| Toon ramps (4-step skin/cloth, 3-step hair) | `DataTexture`s built in `frontend/src/didi/look.ts` | own work | toon shading |
