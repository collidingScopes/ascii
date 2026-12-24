# Video-to-ASCII — Bug Fixes, Features & UI Improvements

This document summarizes all fixes, features, performance optimizations, and UI improvements made to the project.

---

## 1. Video Export Fixes & Direct MP4 Export

### Bugs Found
- **Race condition on recording start**: `toggleVideoRecord()` set `recordVideoState = true` before `videoEncoder` and `muxer` were configured, causing `loop()` to call `encode()` on an undefined encoder (also triggered on Firefox/mobile `MediaRecorder` paths).
- **Dimension mismatch**: `canvas` dimensions were not guaranteed to match the even H.264 `VideoEncoder` / `Mp4Muxer` dimensions.
- **Hardcoded codec profile**: `avc1.42003e` was used without checking `VideoEncoder.isConfigSupported()`, failing on browsers/GPUs that didn't support that profile or mode.
- **`MediaRecorder` option bug**: Passed `{ type: 'video/mp4' }` instead of `{ mimeType }` with no format support check.
- **Blurry exports at higher presets**: Exporting `720p`/`1080p` from a smaller canvas previously upscaled the rasterized bitmap instead of rendering natively.
- **Mid-export mutations**: Changing sliders or controls during export altered the video in real time.
- **Filename & download bugs**: `downloadBlob()` ignored its passed blob, omitted the `video/mp4` MIME type, never cleaned up the temporary `<a>` element, revoked the URL immediately, and used `/` and `:` in filenames (`toLocaleDateString`/`toLocaleTimeString`). `saveImage()` had the same filename issue.
- **Stopping jumped playback**: `toggleVideoRecord()` reset `currentTime = 0` even when stopping a recording.
- **Fallback state race**: Falling back to `MediaRecorder` inside `exportVideoDirect()` resized the canvas back to preview dimensions mid-stream.

### Fixes & New Export Features
- **Direct frame-by-frame MP4 export (`exportVideoDirect`)**: Deterministic offline export via WebCodecs + `mp4-muxer` for uploaded and default videos (with live WebCodecs recording kept for Webcam and `MediaRecorder` fallback for unsupported browsers).
- **Progress bar & cancellation**: Added a sticky-bottom export progress bar with percentage, frame count (`done / total`), ETA, and indeterminate mode for live recordings. Clicking **Start/Stop Video Export** again cancels or stops cleanly.
- **Resolution & FPS presets**:
  - **Export Quality**: `Original`, `480p`, `720p`, `1080p` (native-resolution rendering preserving aspect ratio and even H.264 dimensions).
  - **Export FPS**: `12`, `24`, `30` (default `24`).
- **Higher export quality**: Prefers WebCodecs `bitrateMode: "quantizer"` (`avc` QP 18 for zero rate-control blurring), falls back to High/Main H.264 profiles (`avc1.640034`, `avc1.640033`, `avc1.64002a`, `avc1.4d002a`) with `bitrateMode: "constant"` + `latencyMode: "quality"` (`~0.6 bpp`, `12–50 Mbps`), keyframes every 1 second, VP9-in-MP4 WebCodecs fallback (`vp09.00.41.08`), and `[Export]` console diagnostics.
- **Locked settings during export**: `refresh()` defers updates while exporting and `ASCIIStyles.setLocked(true/false)` freezes style settings so UI changes never affect an in-progress export.
- **Safe filenames**: Sanitized download filenames (`ASCII_YYYY-MM-DD_HH-MM-SS.mp4` / `.png`).
- **MediaRecorder fallback quality**: Added `MediaRecorder.isTypeSupported()` format detection (`.mp4`/`.webm`), explicit `videoBitsPerSecond`, selected `exportFPS`, and auto-stop on video `ended`.

---

## 2. Performance Improvements

- **GPU-accelerated grid downsampling**: `render()` now draws the video natively to `canvasRaw` at grid dimensions (`gridCols × numRows`) instead of reading back full-resolution pixels (`~250×` smaller `getImageData()` readback) and running heavy JS loops with temporary arrays.
- **Faster export loop**: Replaced per-frame `setTimeout(0)` yields (which browsers clamp to `>= 4ms`) with throttled yields (`~32ms`) and throttled progress bar DOM updates (`~45ms`).
- **Hardware encoding**: Added `hardwareAcceleration: "prefer-hardware"` preference with automatic fallback, increased encoder queue drain threshold (`8` → `16`).
- **Instant paused preview**: Added `renderSingleFrame()` called from `refresh()` when paused so tweaking styles or sliders updates immediately without playback lag. Added an `input` listener to the Effect Width slider for live dragging.

---

## 3. Additional Bug Fixes

- **File upload (`ASCII.js`)**:
  - Guarded cancelled file picker (`if (!file) return;`) and only updated `videoType` after a valid file is selected.
  - Blocked file uploads and webcam switches during active direct export.
  - Revoked previous object URLs (`URL.revokeObjectURL`) to prevent memory leaks.
  - Replaced stacking `loadedmetadata` listeners + `setTimeout(..., 2000)` with a single `{ once: true }` listener.
- **Color helpers (`ASCII.js`)**:
  - Fixed swapped **G and B channels** and added `[0, 255]` clamping in `tweakHexColor()`.
  - Added `[0, 255]` clamping in `rgbToHex()`.
  - Added `null` guards and `[0, 1]` factor clamping in `interpolateHex()`.
- **Webcam & playback (`ASCII.js`)**:
  - Guarded `navigator.mediaDevices.getUserMedia` and invalid `aspectRatio` values.
  - `stopVideo()` now stops all tracks and resets `localStream = null`.
  - Added `.catch()` to `play()` calls to avoid unhandled autoplay promise rejections.
- **Bounds checks (`ASCII.js`, `styles.js`)**:
  - Guarded `getImageData()` when `sampleCols <= 0` (`0%` Effect Width).
  - Guarded row/cell array lookups in Classic `renderText()` and all custom styles.
- **HTML markup (`index.html`)**:
  - Removed stray closing `</i>` inside the X social button.
  - Added missing space between `id="gitHubButton"` and `class="socialMediaButton"`.
  - Added cache-busting query strings (`?v=`) for local script/stylesheet reloads.

---

## 4. Modular Visual Styles (`styles.js`)

All new styles live in an isolated file (`styles.js`) with `try/catch` fallbacks in `ASCII.js`. If `styles.js` is removed or encounters an error, the app automatically falls back to the original **Classic** renderer.

- **Classic** — Original renderer (default, unchanged).
- **True Color ASCII** — Direct video-to-ASCII preserving exact original RGB colors, with Paul Bourke's `Detailed` ramp and balanced `Standard` ramp, `Char Set`, `Color Boost`, `Gamma`, `Contrast`, and `Cell BG Tint`.
- **Halftone Dots** — Inverse-rotated sampling with bilinear lookup and non-linear `sqrt(tone)` area scaling (`Circle`, `Square`, `Diamond`, `Dot Scale`, `Grid Angle`, `Original Colors?`).
- **Halftone CMYK** — Independent rotated screen grids at industry-standard print angles (`C: 15°`, `M: 75°`, `Y: 0°`, `K: 45°`) with `multiply`/`screen` blending and `Ink Opacity`.
- **Pixel Blocks** — Mosaic tiles with `Flat`, `Bevel`, and `LED` styles, `Block Gap`, `Block Radius`, and `Original Colors?`.
- **Scanline ASCII** — Retro CRT terminal look with bold typography, phosphor `Glow Strength`, `Scanline Depth`, and `CRT Vignette`.
- **Crosshatch** — Organic engraving strokes with deterministic jitter, `Line Weight`, and neighbor-gradient `Edge Boost`.

Style-specific controls appear directly beneath the **Style** dropdown and dynamically show only the settings relevant to the active style.

---

## 5. UI Improvements (`style.css`)

Without changing existing functions, text, or relative element positions:
- Clean dark theme (`#0b0d14` background with subtle top glow, `#121520` surfaces, subtle borders, `#38d9c0` accent).
- Fixed `#gui` clipping by removing `overflow: hidden` so `dat.gui`'s **Open Controls / Close Controls** button is always visible.
- Fixed color picker swatches so `dat.gui` displays each selected color background properly instead of being overridden.
- Widened `.dg.main` to `280px` with single-line labels and added vertical scrolling (`max-height: calc(100vh - 64px)`) so controls never overflow off screen.
- Modernized the Effect Width slider, canvas frame, Upload video / Use Webcam buttons, About card, export progress bar, and footer social icon buttons.
- Removed the accidental horizontal scrollbar caused by `position: absolute` on `html, body`.
- Set `box-sizing: content-box` on `#canvasDiv` so inline canvas widths stay exact.

---

## Files Changed
- `index.html` — Export progress bar markup, HTML syntax fixes, `styles.js` script tag, cache-busting query params.
- `style.css` — Modern minimal UI styling, `dat.gui` fixes, progress bar styling, responsive tweaks.
- `ASCII.js` — Direct MP4 export, quality/speed improvements, presets, paused preview, bug fixes, and guarded `ASCIIStyles` hooks.
- `styles.js` — Isolated optional styles module.
