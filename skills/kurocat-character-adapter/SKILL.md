---
name: kurocat-character-adapter
description: End-to-end methodology for adapting a new custom 2.5D illustrated character (anime, plush, mascot, VTuber) or parametric cat breed into KuroCat — covering sprite generation, chroma-key atlas packing, unified rig hierarchy, 2nd-order spring physics, 3D desk framing, AI status bubble anchoring, full-stack Rust/TS integration, and visual QA.
---

# KuroCat Character Adapter Skill

Use this workflow whenever a user wants to add a new desktop pet character to KuroCat (from reference photos, anime illustrations, plush toys, or original IP art).

## 0. Choose the Right Adaptation Tier

| Character Type | Approach | Effort |
| --- | --- | --- |
| **Cat breed / real cat photo** (different fur, spots, face shape, ears, heterochromia) | **Parametric Cat JSON** via MCP `get_cat_schema` + `upsert_cat` / `patch_cat` | Zero code changes, instant live 2D + 3D |
| **Non-cat / standing anime, plush, or mascot** (like Rosewatch 铃兰 or Mad Hatter Nailong 奶龙) | **Layered 2.5D Sprite Renderer + `Spring1D` Physics + `RosewatchDesk3D`** | Full modular character with 12 actions & 3D desk |

> **Rule of Thumb**: Do **NOT** build procedural Three.js 3D geometry for anime/plush characters — primitive meshes look rigid and clip badly. Layered 2x RGBA sprites + 2.5D cursor parallax + spring physics + curved strip deformation (`drawFlexVerticalSprite`) achieve a far richer Live2D-like look on top of KuroCat's real 3D keyboard/mouse/trackpad (`RosewatchDesk3D`).

---

## 1. Asset Preparation & Modular Sprite Atlas

### 1.1 Layer Decomposition Strategy
Split the character into rigid + animated modules before packing a single **2x RGBA WebP atlas** (`src/assets/<id>/parts.webp`):
- **`torso`**: Main body/outfit silhouette (with **clean sleeve openings** where arms emerge; avoid painting static arms over the desk).
- **`head`**: **EYELESS / clean-skinned face** (keep nose, blush/cheeks, ears, base hair silhouette, but leave eye sockets clean!).
  - **Critical Pitfall**: Never paint solid flat-color ovals over static baked eyes to fake blinking — flat fills clash visibly against plush/shaded skin. Starting from an eyeless head lets closed/blinking/angry/happy eyelids reveal the real underlying skin/plush texture seamlessly.
- **Dynamic accessories** (separate layers for secondary physics):
  - Hat / hairband (`hat`), fluttering feather/ribbon (`feather`), hair strands (`hairLeft` / `hairRight`), bow tie / collar (`bowtie`), pocket watch / pendant (`watch`), skirt (`skirt`), legs (`leg` / `legLeft` / `legRight`), tail (`tail`).

### 1.2 Chroma-Key Extraction, Despill & Atlas Packing
Generate reference layers on a solid uniform chroma background (e.g. bright green `#00FF00` or pure white when the character has green eyes/clothing — **never** use green screen if the character has emerald eyes or green clothes unless you mask the eyes!).

Recommended Python (`Pillow` + `numpy`) packing workflow:
1. Extract foreground via HSV/distance chroma-keying + edge **color despill** (clamp spill channel to `min(R, B)` on semi-transparent boundary pixels) + subtle 1px alpha feathering.
2. Crop each part tightly with a `4–6px` transparent padding gutter (prevents bilinear atlas bleeding).
3. Pack all parts into one 2x-resolution lossless/near-lossless WebP (`quality=92, method=6`) at `src/assets/<id>/parts.webp`.
4. Emit `src/<id>Parts.ts` exporting `[sx, sy, sw, sh, anchorX, anchorY]` tuples where `(sx, sy, sw, sh)` are 2x atlas pixels and `(anchorX, anchorY)` are 1x art-space coordinates matching the base art canvas (e.g. `500x500` or `556x700`).

---

## 2. Zero-Detachment Rigging & Unified Transform Hierarchy

Every visual detachment bug comes from applying mismatched transforms to connected body parts. Follow this exact draw order inside a **single unified torso transform** (`translate + lean rotation + squash/stretch`):

1. **Ground shadow** (ellipse beneath feet, softens during jump/drag).
2. **Back hair / tail** (behind torso, driven by `Spring1D` or `drawFlexVerticalSprite`).
3. **Legs & feet** (anchored under torso hip pivot, with idle toe-tap / jump / kick offsets).
4. **Torso / outfit** (`part('torso')`).
5. **Neck bridge** (subtle shaded neck connector bridging torso collar and head pivot so extreme head tilts never leave a gap).
6. **Head group** (pivoted at `NECK_PIVOT`, rotated by `headTilt + lean * 0.45`, shifted by micro-nod spring + 2.5D cursor parallax):
   - Head sprite (`part('head')`)
   - **Procedural Live2D eyes**: placed at measured socket centers with **clamped gaze parallax (`±4.5px`)** so eyes never drift outside the face contour. Draw closed/blinking/happy/angry eyes purely as crisp curved lash/lid arcs + highlights — never opaque solid skin patches!
   - Expressive mouth (smile, open cheer, pout, yawn, startled)
   - Front hair / hat (`part('hat')` with spring vertical bounce & tilt) + fluttering feather (`drawFlexVerticalSprite` 10–14 strips).
7. **Bow tie / pocket watch / chest accessories** (spring-coupled to torso acceleration).
8. **Arms & paws/hands (drawn inside torso transform!)**:
   - Measure exact sleeve-opening / shoulder centers directly from the `torso` sprite (`SHOULDER.left`, `SHOULDER.right`).
   - Draw arms as **continuous tapered cubic-bezier filled polygons / smooth variable-width strokes** with radial/linear shading — **NEVER stamp overlapping circles along a spline** (causes ribbed "caterpillar" seams).
   - **Sleeve seating trick**: Re-draw a tiny clipped slice of the torso's upper sleeve cuff lip **over** the arm root so the arm visibly emerges from *inside* the sleeve!
   - Enlarge raised/waving hands (`1.22x–1.28x`) to match foreshortening perspective when lifted toward the viewer.
   - Hands reaching toward keys/mouse project from `RosewatchDesk3D.keyPoint(id)` / mouse anchor (`overDesk` layer drawn *above* the 3D keyboard canvas when typing/clicking).

---

## 3. 2.5D Liveliness & Secondary Physics (`src/springPhysics.ts`)

Reuse KuroCat's built-in 2.5D physics primitives:
- **`Spring1D`**: 2nd-order damped harmonic oscillator (`step(target, dt, stiffness, damping)` + `impulse(v)`):
  - Head nod/tilt impulses on keystrokes, mouse clicks, petting, and landing.
  - Hat bounce, bow tie bob, pocket watch pendulum swing, tail wag velocity.
- **`drawFlexVerticalSprite`**: Renders a sprite in `10–16` overlapping horizontal strips with progressive quadratic bend & sway — ideal for twin-tail hair, fluttering hat feathers, skirts, capes, and ribbons.
- **2.5D Cursor Parallax**: Subtle opposite-depth shift between back hair/tail (`-0.4x`), torso (`0.25x`), face/eyes (`1.0x`), and foreground hat/accessories (`1.3x`).
- **12 Expressive Actions**: Support `rosewatchMotion.ts` actions (`stand`, `crouch`, `jump`, `twist`, `walk`, `dance`, `finger_dance`, `wave`, `kick`, `shy`, `delight`, `pout`) + drag lift/swing + petting zones (`head`, `nose`, `chin`, `body`, `hand`).

---

## 4. 3D Desk Framing & AI Status Bubble Calibration

### 4.1 3D Keyboard Vertical Framing (`src/catEngine.ts`)
`RosewatchDesk3D` computes vertical camera framing via:
`0.1 + ((height / 2 - targetY) * distance) / focalPixels`
- **Important Sign Rule**: **Smaller `targetY` moves the 3D keyboard LOWER on screen**; larger `targetY` moves it HIGHER.
- Reference values:
  - Slender tall character (`rosewatch`): `standingDeskY() = 224` (`232` for 108-key).
  - Compact/plump character with visible bow tie/vest (`nailong`): `standingDeskY() = 154` (`158` for 108-key).
- Set complementary keycap accent colors via `rosewatchDesk.setAccentColors(primaryHex, secondaryHex)` in `syncStandingDeskTheme()`.

### 4.2 AI Status Bubble Head Anchor (`src/agentCompanion.ts`)
Register the character's top-of-head fraction in `STANDING_CHARACTER_HEAD_TOP` (`src/agentCompanion.ts`):
```ts
// headTopFrac ≈ (ART_TOP + visualHeadTopArtY * ART_SCALE) / logicalH
const STANDING_CHARACTER_HEAD_TOP = {
  rosewatch: { normal: [0.062, 0.060, 0.058], peek: 0.255 },
  nailong:   { normal: [0.055, 0.053, 0.051], peek: 0.255 },
  // <new_id>: { normal: [frac65, frac98, frac108], peek: fracPeek },
};
```
This guarantees floating AI Coding Companion pills (`Codex` / `Claude` / `MCP`) hug closely right above the character's head/hat at every scale (including small bottom-right-anchored 2D scales) and never drift off-screen.

---

## 5. Full-Stack Integration Checklist

1. **Assets & Renderer (TypeScript)**
   - `src/assets/<id>/parts.webp` — 2x RGBA WebP modular sprite atlas.
   - `src/<id>Parts.ts` — atlas rects & 1x art-space anchors.
   - `src/<id>Renderer.ts` — renderer class implementing `update`, `drawBack`, `drawFront` (or `draw`), `onKeyDown`, `onKeyUp`, `onMouseAction`, `petAt`, `touchZone`, `triggerMotion`, `keyPressure`, `isMouseContact`.
2. **Skin Registration & Engine Wiring (TypeScript)**
   - `src/catSkins.ts` — export `<ID>_ID`, add to `isStandingCustomBreed`, `isIllustratedBreed`, and `DEFAULT_BUILTIN_CATS`.
   - `src/catEngine.ts` — instantiate renderer, wire `standingAvatar`, `standingDeskY()`, `syncStandingDeskTheme()`, and `spriteRenderer`.
   - `src/agentCompanion.ts` — register `STANDING_CHARACTER_HEAD_TOP['<id>']`.
3. **Localization (All 9 Locales)**
   - `locales/{zh-CN,zh-TW,en-US,ja-JP,ko-KR,es-ES,pt-BR,ru-RU,de-DE}.json` — add `breed.<id>` localized name.
4. **Rust Backend (`src-tauri` & `src-kylin`)**
   - `src-tauri/src/cats.rs` — add built-in skin entry in `builtin_cats()`.
   - `src-tauri/src/lib.rs` — add `"<id>"` to `is_standing` (enables standing silhouette hit-testing & 2D stage mapping).
   - `src-tauri/src/tray.rs` — add `"<id>"` to illustrated breeds list (`feed_treat` enable guard).
   - `src-tauri/src/mcp.rs` — add `"<id>"` to non-cat name-tag guard & tool descriptions.
   - `src-kylin/src/tray.rs` & `src-kylin/src/app.rs` — add `"<id>"` alongside `"dafeiyu"` / `"rosewatch"` / `"nailong"`.

---

## 6. Verification & Visual QA Protocol

1. **Typecheck & Bundle**: `npm run build` (`tsc && vite build`) must exit `0` with zero warnings/errors.
2. **Rust Unit Tests**: `cargo test --manifest-path src-tauri/Cargo.toml --lib` must pass.
3. **Live Browser Visual Inspection**:
   - Launch Vite preview and open `http://localhost:4173/obs.html?breed=<id>` (and test `?layout=macbook`, `?white=1`, `?scale=0.5`).
   - Verify **every visual edge case**:
     - Idle pose: head/torso/hat/collar seamless, zero floating gaps, keyboard doesn't obscure key outfit details.
     - Arms & sleeves: arm roots sit cleanly inside sleeve cuffs; smooth taper with zero ribbing; raised hands properly proportioned.
     - Blinking & expressions: closed/happy/angry eyes show clean skin/plush texture underneath (no color-mismatch patches); gaze stays inside eye sockets.
     - Typing & mouse: paws/hands accurately reach 3D keycaps & mouse/trackpad.
     - AI status bubble: dispatch a test `working` bubble and verify it hugs closely right above the head/hat and stays inside viewport bounds.
