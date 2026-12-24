/*
 * Optional modular visual styles for Video-to-ASCII.
 * Completely isolated from ASCII.js: if this file fails to load or throws an
 * error at runtime, ASCII.js automatically falls back to the Classic renderer.
 */
(function (global) {
    "use strict";

    const STYLE_NAMES = [
        "Classic",
        "True Color ASCII",
        "Halftone Dots",
        "Halftone CMYK",
        "Pixel Blocks",
        "Scanline ASCII",
        "Crosshatch",
    ];

    // Ordered from sparsest (darkest) to densest (brightest) for dark backgrounds
    const CHAR_SETS = {
        Classic: "    ``..--^^~~<>??123456789%%&&@@",
        Detailed: " .'`^\",:;Il!i><~+_-?][}{1)(|\\/tfjrxnuvczXYUJCLQ0OZmwqpdbkhao*#MW&8%B@$",
        Standard: " .:-=+*#%@",
        Blocks: " ░▒▓█",
        Binary: " 01",
        Minimal: " .oO@",
    };

    const options = {
        style: "Classic",
        charSet: "Standard",
        useOriginalColors: true,
        colorBoost: 1.2,
        gamma: 1.1,
        contrast: 1.15,
        videoBgOpacity: 0.1,
        // Halftone options
        dotShape: "Circle",
        dotScale: 1.05,
        gridAngle: 45,
        inkOpacity: 0.9,
        // Pixel Blocks options
        blockStyle: "Bevel",
        blockGap: 0.12,
        blockRadius: 0.24,
        // Scanline options
        glowStrength: 0.45,
        scanlineStrength: 0.32,
        vignette: 0.35,
        // Crosshatch options
        lineThickness: 1.15,
        edgeBoost: 0.45,
    };

    let lockedOptions = null;

    const OPTION_VISIBILITY = {
        charSet: ["True Color ASCII", "Scanline ASCII"],
        useOriginalColors: ["Halftone Dots", "Pixel Blocks", "Scanline ASCII", "Crosshatch"],
        colorBoost: ["True Color ASCII", "Halftone Dots", "Halftone CMYK", "Pixel Blocks", "Scanline ASCII", "Crosshatch"],
        gamma: ["True Color ASCII", "Halftone Dots", "Halftone CMYK", "Pixel Blocks", "Scanline ASCII", "Crosshatch"],
        contrast: ["True Color ASCII", "Halftone Dots", "Halftone CMYK", "Pixel Blocks", "Scanline ASCII", "Crosshatch"],
        videoBgOpacity: ["True Color ASCII", "Scanline ASCII"],
        dotShape: ["Halftone Dots"],
        dotScale: ["Halftone Dots", "Halftone CMYK"],
        gridAngle: ["Halftone Dots"],
        inkOpacity: ["Halftone CMYK"],
        blockStyle: ["Pixel Blocks"],
        blockGap: ["Pixel Blocks"],
        blockRadius: ["Pixel Blocks"],
        glowStrength: ["Scanline ASCII"],
        scanlineStrength: ["Scanline ASCII"],
        vignette: ["Scanline ASCII"],
        lineThickness: ["Crosshatch"],
        edgeBoost: ["Crosshatch"],
    };

    const controllerMap = {};

    function getActiveOptions() {
        return lockedOptions || options;
    }

    function setLocked(locked) {
        lockedOptions = locked ? Object.assign({}, options) : null;
    }

    function getStyle() {
        return getActiveOptions().style || "Classic";
    }

    function clamp(v, min, max) {
        return v < min ? min : v > max ? max : v;
    }

    function mapTone(rawNorm, opts, invert) {
        let norm = clamp(rawNorm, 0, 1);
        if (invert) norm = 1 - norm;
        const gamma = opts.gamma || 1.0;
        const gammaAdjusted = Math.pow(norm, gamma);
        return clamp((gammaAdjusted - 0.5) * opts.contrast + 0.5, 0, 1);
    }

    function boostColor(r, g, b, boost) {
        const gray = 0.299 * r + 0.587 * g + 0.114 * b;
        return [
            clamp(Math.round(gray + (r - gray) * boost), 0, 255),
            clamp(Math.round(gray + (g - gray) * boost), 0, 255),
            clamp(Math.round(gray + (b - gray) * boost), 0, 255),
        ];
    }

    function getSafeRgb(colorData, row, col, fallbackGray) {
        const rowArr = colorData && colorData[row];
        const cell = rowArr && rowArr[col];
        if (cell && Number.isFinite(cell[0]) && Number.isFinite(cell[1]) && Number.isFinite(cell[2])) {
            return cell;
        }
        const g = clamp(Math.round(fallbackGray || 0), 0, 255);
        return [g, g, g];
    }

    // Smooth bilinear color & luminance sampling for alias-free rotated halftone grids
    function sampleBilinear(colorData, numRows, numCols, fx, fy) {
        const x = clamp(fx, 0, numCols - 1);
        const y = clamp(fy, 0, numRows - 1);
        const x0 = Math.floor(x);
        const y0 = Math.floor(y);
        const x1 = Math.min(numCols - 1, x0 + 1);
        const y1 = Math.min(numRows - 1, y0 + 1);
        const tx = x - x0;
        const ty = y - y0;

        const c00 = getSafeRgb(colorData, y0, x0, 0);
        const c10 = getSafeRgb(colorData, y0, x1, 0);
        const c01 = getSafeRgb(colorData, y1, x0, 0);
        const c11 = getSafeRgb(colorData, y1, x1, 0);

        const w00 = (1 - tx) * (1 - ty);
        const w10 = tx * (1 - ty);
        const w01 = (1 - tx) * ty;
        const w11 = tx * ty;

        return [
            c00[0] * w00 + c10[0] * w10 + c01[0] * w01 + c11[0] * w11,
            c00[1] * w00 + c10[1] * w10 + c01[1] * w01 + c11[1] * w11,
            c00[2] * w00 + c10[2] * w10 + c01[2] * w01 + c11[2] * w11,
        ];
    }

    function getCharForValue(norm, setName) {
        const chars = CHAR_SETS[setName] || CHAR_SETS.Standard;
        const idx = clamp(Math.floor(norm * (chars.length - 1)), 0, chars.length - 1);
        return chars[idx];
    }

    function hexToRgb(hex) {
        const m = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex || "#ffffff");
        return m ? [parseInt(m[1], 16), parseInt(m[2], 16), parseInt(m[3], 16)] : [255, 255, 255];
    }

    function interpolateRgb(hex1, hex2, t) {
        const c1 = hexToRgb(hex1);
        const c2 = hexToRgb(hex2);
        const k = clamp(t, 0, 1);
        return [
            Math.round(c1[0] + (c2[0] - c1[0]) * k),
            Math.round(c1[1] + (c2[1] - c1[1]) * k),
            Math.round(c1[2] + (c2[2] - c1[2]) * k),
        ];
    }

    function rgbStr(rgb, alpha) {
        if (alpha === undefined || alpha >= 1) {
            return `rgb(${rgb[0]},${rgb[1]},${rgb[2]})`;
        }
        return `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${clamp(alpha, 0, 1).toFixed(3)})`;
    }

    function drawRoundedRect(ctx, x, y, w, h, r) {
        const radius = Math.max(0, Math.min(r, w / 2, h / 2));
        ctx.beginPath();
        ctx.moveTo(x + radius, y);
        ctx.lineTo(x + w - radius, y);
        ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
        ctx.lineTo(x + w, y + h - radius);
        ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
        ctx.lineTo(x + radius, y + h);
        ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
        ctx.lineTo(x, y + radius);
        ctx.quadraticCurveTo(x, y, x + radius, y);
        ctx.closePath();
    }

    // Deterministic hash for subtle organic crosshatch jitter (zero frame flicker)
    function hash2D(x, y) {
        const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
        return n - Math.floor(n);
    }

    // 1. True Color ASCII (ITU-R BT.601 luma + gamma + contrast + crisp original RGB)
    function renderTrueColorAscii(state, opts) {
        const {
            ctx, canvasWidth, canvasHeight, effectWidth,
            numCols, numRows, pixelSize, fontSize, fontSizeFactor, fontFamily,
            grayscaleDataArray, avgColorDataArray, backgroundColor,
            threshold, invertToggle, animationType, textInput,
        } = state;

        const effectPx = canvasWidth * effectWidth;
        ctx.fillStyle = backgroundColor;
        ctx.fillRect(0, 0, effectPx, canvasHeight);

        const baseFontSize = Math.max(5, Math.min(pixelSize * 2.4, fontSize * (fontSizeFactor / 3) * 1.08));
        ctx.font = `600 ${baseFontSize.toFixed(1)}px ${fontFamily}`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";

        const bgOpacity = opts.videoBgOpacity;
        const safeText = textInput && textInput.length > 0 ? textInput : "ASCII";

        for (let row = 0; row < numRows; row++) {
            const grayRow = grayscaleDataArray[row];
            if (!grayRow) continue;
            const cy = row * pixelSize + pixelSize / 2;
            const y = row * pixelSize;
            for (let col = 0; col < numCols; col++) {
                const gray = grayRow[col];
                if (gray === undefined) continue;
                const rawRgb = getSafeRgb(avgColorDataArray, row, col, gray);
                const rgb = boostColor(rawRgb[0], rawRgb[1], rawRgb[2], opts.colorBoost);
                const tone = mapTone(gray / 255, opts, invertToggle);

                const x = col * pixelSize;

                if (bgOpacity > 0) {
                    ctx.fillStyle = rgbStr(rgb, bgOpacity);
                    ctx.fillRect(x, y, pixelSize, pixelSize);
                }

                if (tone <= threshold * 0.55) continue;

                const char = animationType === "User Text"
                    ? safeText[(row * numCols + col) % safeText.length]
                    : getCharForValue(tone, opts.charSet);

                if (!char || char === " ") continue;

                ctx.fillStyle = rgbStr(rgb);
                ctx.fillText(char, x + pixelSize / 2, cy);
            }
        }
        ctx.textAlign = "start";
        ctx.textBaseline = "alphabetic";
    }

    // 2. Halftone Dots (inverse-rotated sampling + bilinear lookup + sqrt area scaling)
    function renderHalftoneDots(state, opts) {
        const {
            ctx, canvasWidth, canvasHeight, effectWidth,
            numCols, numRows, pixelSize, avgColorDataArray,
            backgroundColor, fontColor, fontColor2, threshold, invertToggle,
        } = state;

        const effectPx = canvasWidth * effectWidth;
        ctx.save();
        ctx.beginPath();
        ctx.rect(0, 0, effectPx, canvasHeight);
        ctx.clip();

        ctx.fillStyle = backgroundColor;
        ctx.fillRect(0, 0, effectPx, canvasHeight);
        if (!numCols || !numRows || !avgColorDataArray || !avgColorDataArray.length) {
            ctx.restore();
            return;
        }

        const step = Math.max(4, pixelSize);
        const angleRad = ((opts.gridAngle || 0) * Math.PI) / 180;
        const cosA = Math.cos(angleRad);
        const sinA = Math.sin(angleRad);
        const cx = effectPx / 2;
        const cy = canvasHeight / 2;
        const halfDiag = Math.hypot(effectPx, canvasHeight) / 2 + step;
        const maxRadius = step * 0.56 * opts.dotScale;

        for (let gy = -halfDiag; gy <= halfDiag; gy += step) {
            for (let gx = -halfDiag; gx <= halfDiag; gx += step) {
                const px = cx + gx * cosA - gy * sinA;
                const py = cy + gx * sinA + gy * cosA;
                if (px < -step || px > effectPx + step || py < -step || py > canvasHeight + step) continue;

                const sample = sampleBilinear(avgColorDataArray, numRows, numCols, px / pixelSize - 0.5, py / pixelSize - 0.5);
                const lum = (0.299 * sample[0] + 0.587 * sample[1] + 0.114 * sample[2]) / 255;
                const tone = mapTone(lum, opts, invertToggle);
                if (tone <= threshold * 0.45) continue;

                const radius = Math.sqrt(tone) * maxRadius;
                if (radius < 0.45) continue;

                const rgb = opts.useOriginalColors
                    ? boostColor(sample[0], sample[1], sample[2], opts.colorBoost)
                    : interpolateRgb(fontColor, fontColor2, tone);

                ctx.fillStyle = rgbStr(rgb);

                if (opts.dotShape === "Square") {
                    const s = radius * 1.72;
                    ctx.fillRect(px - s / 2, py - s / 2, s, s);
                } else if (opts.dotShape === "Diamond") {
                    const d = radius * 1.25;
                    ctx.beginPath();
                    ctx.moveTo(px, py - d);
                    ctx.lineTo(px + d, py);
                    ctx.lineTo(px, py + d);
                    ctx.lineTo(px - d, py);
                    ctx.closePath();
                    ctx.fill();
                } else {
                    ctx.beginPath();
                    ctx.arc(px, py, radius, 0, Math.PI * 2);
                    ctx.fill();
                }
            }
        }
        ctx.restore();
    }

    // 3. Halftone CMYK (true industry-standard 15°/75°/0°/45° independent rotated screens)
    function renderHalftoneCMYK(state, opts) {
        const {
            ctx, canvasWidth, canvasHeight, effectWidth,
            numCols, numRows, pixelSize, avgColorDataArray, invertToggle,
        } = state;

        const effectPx = canvasWidth * effectWidth;
        ctx.save();
        ctx.beginPath();
        ctx.rect(0, 0, effectPx, canvasHeight);
        ctx.clip();

        ctx.fillStyle = invertToggle ? "#0f1016" : "#f8f4ec";
        ctx.fillRect(0, 0, effectPx, canvasHeight);
        if (!numCols || !numRows || !avgColorDataArray || !avgColorDataArray.length) {
            ctx.restore();
            return;
        }
        ctx.globalCompositeOperation = invertToggle ? "screen" : "multiply";

        const alpha = clamp(opts.inkOpacity || 0.9, 0.3, 1.0);
        const channels = [
            { key: "C", angle: 15, color: `rgba(0, 174, 239, ${alpha})` },
            { key: "M", angle: 75, color: `rgba(236, 0, 140, ${alpha})` },
            { key: "Y", angle: 0,  color: `rgba(255, 242, 0, ${alpha})` },
            { key: "K", angle: 45, color: `rgba(32, 28, 30, ${Math.min(1, alpha + 0.06)})` },
        ];

        const step = Math.max(5, pixelSize);
        const maxRadius = step * 0.64 * opts.dotScale;
        const cx = effectPx / 2;
        const cy = canvasHeight / 2;
        const halfDiag = Math.hypot(effectPx, canvasHeight) / 2 + step;

        for (let ch = 0; ch < channels.length; ch++) {
            const spec = channels[ch];
            const rad = (spec.angle * Math.PI) / 180;
            const cosA = Math.cos(rad);
            const sinA = Math.sin(rad);

            ctx.fillStyle = spec.color;
            ctx.beginPath();

            for (let gy = -halfDiag; gy <= halfDiag; gy += step) {
                for (let gx = -halfDiag; gx <= halfDiag; gx += step) {
                    const px = cx + gx * cosA - gy * sinA;
                    const py = cy + gx * sinA + gy * cosA;
                    if (px < -step || px > effectPx + step || py < -step || py > canvasHeight + step) continue;

                    const sample = sampleBilinear(avgColorDataArray, numRows, numCols, px / pixelSize - 0.5, py / pixelSize - 0.5);
                    const boosted = boostColor(sample[0], sample[1], sample[2], opts.colorBoost);

                    const rc = 1 - boosted[0] / 255;
                    const mc = 1 - boosted[1] / 255;
                    const yc = 1 - boosted[2] / 255;
                    const kc = Math.min(rc, mc, yc);
                    const denom = 1 - kc || 1;

                    let rawVal = 0;
                    if (spec.key === "C") rawVal = kc >= 0.999 ? 0 : (rc - kc) / denom;
                    else if (spec.key === "M") rawVal = kc >= 0.999 ? 0 : (mc - kc) / denom;
                    else if (spec.key === "Y") rawVal = kc >= 0.999 ? 0 : (yc - kc) / denom;
                    else rawVal = kc;

                    const val = mapTone(rawVal, opts, false);
                    if (val < 0.04) continue;

                    const radius = Math.sqrt(val) * maxRadius;
                    if (radius < 0.4) continue;

                    ctx.moveTo(px + radius, py);
                    ctx.arc(px, py, radius, 0, Math.PI * 2);
                }
            }
            ctx.fill();
        }
        ctx.restore();
    }

    // 4. Pixel Blocks (Flat / Bevel / LED mosaic tiles)
    function renderPixelBlocks(state, opts) {
        const {
            ctx, canvasWidth, canvasHeight, effectWidth,
            numCols, numRows, pixelSize, grayscaleDataArray, avgColorDataArray,
            backgroundColor, fontColor, fontColor2, threshold, invertToggle,
        } = state;

        const effectPx = canvasWidth * effectWidth;
        ctx.fillStyle = backgroundColor;
        ctx.fillRect(0, 0, effectPx, canvasHeight);

        const gap = pixelSize * clamp(opts.blockGap, 0, 0.45);
        const size = Math.max(1.5, pixelSize - gap);
        const radius = size * clamp(opts.blockRadius, 0, 0.5);
        const mode = opts.blockStyle || "Bevel";

        for (let row = 0; row < numRows; row++) {
            const grayRow = grayscaleDataArray[row];
            if (!grayRow) continue;
            const y = row * pixelSize + gap / 2;
            for (let col = 0; col < numCols; col++) {
                const gray = grayRow[col];
                if (gray === undefined) continue;
                const tone = mapTone(gray / 255, opts, invertToggle);
                if (tone <= threshold * 0.3) continue;

                const rgb = opts.useOriginalColors
                    ? boostColor(...getSafeRgb(avgColorDataArray, row, col, gray), opts.colorBoost)
                    : interpolateRgb(fontColor, fontColor2, tone);

                const x = col * pixelSize + gap / 2;

                if (mode === "LED") {
                    const ledGrad = ctx.createRadialGradient(
                        x + size * 0.38, y + size * 0.32, size * 0.05,
                        x + size * 0.5, y + size * 0.5, size * 0.65
                    );
                    ledGrad.addColorStop(0, `rgb(${Math.min(255, rgb[0] + 55)},${Math.min(255, rgb[1] + 55)},${Math.min(255, rgb[2] + 55)})`);
                    ledGrad.addColorStop(0.55, rgbStr(rgb));
                    ledGrad.addColorStop(1, `rgb(${Math.max(0, rgb[0] - 48)},${Math.max(0, rgb[1] - 48)},${Math.max(0, rgb[2] - 48)})`);
                    ctx.fillStyle = ledGrad;
                } else {
                    ctx.fillStyle = rgbStr(rgb);
                }

                if (radius > 0.5) {
                    drawRoundedRect(ctx, x, y, size, size, radius);
                    ctx.fill();
                } else {
                    ctx.fillRect(x, y, size, size);
                }

                if (mode === "Bevel" && size >= 5) {
                    ctx.fillStyle = "rgba(255,255,255,0.16)";
                    ctx.fillRect(x + radius * 0.5, y, Math.max(1, size - radius), Math.max(1, size * 0.14));
                    ctx.fillStyle = "rgba(0,0,0,0.22)";
                    ctx.fillRect(x + radius * 0.5, y + size * 0.86, Math.max(1, size - radius), Math.max(1, size * 0.14));
                }
            }
        }
    }

    // 5. Scanline ASCII (CRT phosphor glow + crisp scanlines + subtle vignette)
    function renderScanlineAscii(state, opts) {
        const {
            ctx, canvasWidth, canvasHeight, effectWidth,
            numCols, numRows, pixelSize, fontSize, fontSizeFactor, fontFamily,
            grayscaleDataArray, avgColorDataArray, backgroundColor,
            fontColor, fontColor2, threshold, invertToggle,
        } = state;

        const effectPx = canvasWidth * effectWidth;
        ctx.fillStyle = backgroundColor;
        ctx.fillRect(0, 0, effectPx, canvasHeight);

        const baseFontSize = Math.max(5, Math.min(pixelSize * 2.5, fontSize * (fontSizeFactor / 3) * 1.05));
        ctx.font = `600 ${baseFontSize.toFixed(1)}px ${fontFamily}`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";

        const useGlow = opts.glowStrength > 0.05;
        const glowRadius = 5 * opts.glowStrength;

        for (let row = 0; row < numRows; row++) {
            const grayRow = grayscaleDataArray[row];
            if (!grayRow) continue;
            const y = row * pixelSize;
            const cy = y + pixelSize / 2;
            for (let col = 0; col < numCols; col++) {
                const gray = grayRow[col];
                if (gray === undefined) continue;
                const tone = mapTone(gray / 255, opts, invertToggle);
                const x = col * pixelSize;

                const rgb = opts.useOriginalColors
                    ? boostColor(...getSafeRgb(avgColorDataArray, row, col, gray), opts.colorBoost)
                    : interpolateRgb(fontColor, fontColor2, tone);

                if (opts.videoBgOpacity > 0) {
                    if (useGlow) ctx.shadowBlur = 0;
                    ctx.fillStyle = rgbStr(rgb, opts.videoBgOpacity);
                    ctx.fillRect(x, y, pixelSize, pixelSize);
                }

                if (tone <= threshold * 0.45) continue;

                const char = getCharForValue(tone, opts.charSet);
                if (!char || char === " ") continue;

                const color = rgbStr(rgb);
                ctx.fillStyle = color;
                if (useGlow) {
                    ctx.shadowColor = color;
                    ctx.shadowBlur = glowRadius;
                }
                ctx.fillText(char, x + pixelSize / 2, cy);
            }
        }

        ctx.shadowBlur = 0;
        ctx.textAlign = "start";
        ctx.textBaseline = "alphabetic";

        // Crisp CRT horizontal scanlines
        const scanAlpha = clamp(opts.scanlineStrength, 0, 0.85);
        if (scanAlpha > 0) {
            const step = Math.max(2, Math.floor(pixelSize / 3));
            const lineH = Math.max(1, Math.floor(step * 0.85));
            ctx.fillStyle = `rgba(0,0,0,${scanAlpha.toFixed(2)})`;
            for (let y = 0; y < canvasHeight; y += step * 2) {
                ctx.fillRect(0, y, effectPx, lineH);
            }
        }

        // Subtle CRT edge vignette
        const vig = clamp(opts.vignette || 0, 0, 0.85);
        if (vig > 0.02) {
            const vGrad = ctx.createRadialGradient(
                effectPx * 0.5, canvasHeight * 0.5, Math.min(effectPx, canvasHeight) * 0.25,
                effectPx * 0.5, canvasHeight * 0.5, Math.max(effectPx, canvasHeight) * 0.75
            );
            vGrad.addColorStop(0, "rgba(0,0,0,0)");
            vGrad.addColorStop(1, `rgba(0,0,0,${vig.toFixed(2)})`);
            ctx.fillStyle = vGrad;
            ctx.fillRect(0, 0, effectPx, canvasHeight);
        }
    }

    // 6. Crosshatch (organic deterministic engraving + edge-boosted ink contours)
    function renderCrosshatch(state, opts) {
        const {
            ctx, canvasWidth, canvasHeight, effectWidth,
            numCols, numRows, pixelSize, grayscaleDataArray, avgColorDataArray,
            backgroundColor, fontColor, fontColor2, threshold, invertToggle,
        } = state;

        const effectPx = canvasWidth * effectWidth;
        ctx.fillStyle = backgroundColor;
        ctx.fillRect(0, 0, effectPx, canvasHeight);
        ctx.lineCap = "round";

        const edgeBoost = clamp(opts.edgeBoost || 0, 0, 1.5);

        for (let row = 0; row < numRows; row++) {
            const grayRow = grayscaleDataArray[row];
            if (!grayRow) continue;
            const y = row * pixelSize;
            const p = pixelSize;
            for (let col = 0; col < numCols; col++) {
                const gray = grayRow[col];
                if (gray === undefined) continue;
                const baseTone = mapTone(gray / 255, opts, invertToggle);

                // Simple neighbor gradient magnitude to accentuate silhouettes & outlines
                let edge = 0;
                if (edgeBoost > 0.01 && col + 1 < numCols && row + 1 < numRows && grayscaleDataArray[row + 1]) {
                    const gx = Math.abs((grayRow[col + 1] ?? gray) - gray);
                    const gy = Math.abs((grayscaleDataArray[row + 1][col] ?? gray) - gray);
                    edge = clamp(((gx + gy) / 255) * edgeBoost, 0, 0.75);
                }

                const tone = clamp(baseTone + edge, 0, 1);
                if (tone <= threshold * 0.38) continue;

                const rgb = opts.useOriginalColors
                    ? boostColor(...getSafeRgb(avgColorDataArray, row, col, gray), opts.colorBoost)
                    : interpolateRgb(fontColor, fontColor2, tone);

                const x = col * pixelSize;
                const j1 = (hash2D(col, row) - 0.5) * p * 0.14;
                const j2 = (hash2D(row + 17, col + 31) - 0.5) * p * 0.14;

                ctx.strokeStyle = rgbStr(rgb);
                ctx.lineWidth = Math.max(0.65, opts.lineThickness * (0.5 + tone * 0.85));

                ctx.beginPath();
                // Layer 1: forward diagonal
                ctx.moveTo(x + p * 0.08 + j1, y + p * 0.92 + j2);
                ctx.lineTo(x + p * 0.92 - j2, y + p * 0.08 - j1);

                // Layer 2: reverse diagonal
                if (tone > 0.34) {
                    ctx.moveTo(x + p * 0.08 - j2, y + p * 0.08 + j1);
                    ctx.lineTo(x + p * 0.92 + j1, y + p * 0.92 - j2);
                }
                // Layer 3: horizontal engraving
                if (tone > 0.62) {
                    ctx.moveTo(x + p * 0.05, y + p * 0.5 + j1);
                    ctx.lineTo(x + p * 0.95, y + p * 0.5 - j1);
                }
                // Layer 4: vertical cross-stroke for deepest tones / strong edges
                if (tone > 0.84) {
                    ctx.moveTo(x + p * 0.5 + j2, y + p * 0.05);
                    ctx.lineTo(x + p * 0.5 - j2, y + p * 0.95);
                }
                ctx.stroke();
            }
        }
    }

    function render(state) {
        const opts = getActiveOptions();
        switch (opts.style) {
            case "True Color ASCII":
                renderTrueColorAscii(state, opts);
                return true;
            case "Halftone Dots":
                renderHalftoneDots(state, opts);
                return true;
            case "Halftone CMYK":
                renderHalftoneCMYK(state, opts);
                return true;
            case "Pixel Blocks":
                renderPixelBlocks(state, opts);
                return true;
            case "Scanline ASCII":
                renderScanlineAscii(state, opts);
                return true;
            case "Crosshatch":
                renderCrosshatch(state, opts);
                return true;
            case "Classic":
            default:
                return false;
        }
    }

    function getControllerRow(ctrl) {
        if (!ctrl || !ctrl.domElement) return null;
        return ctrl.domElement.closest("li");
    }

    function updateVisibleControls() {
        const activeStyle = options.style;
        Object.keys(controllerMap).forEach((key) => {
            const li = getControllerRow(controllerMap[key]);
            if (!li) return;
            const allowed = OPTION_VISIBILITY[key] || [];
            li.style.display = allowed.includes(activeStyle) ? "" : "none";
        });
    }

    function markStyleRow(ctrl) {
        const li = getControllerRow(ctrl);
        if (li) li.classList.add("style-option-row");
    }

    function attachControls(gui, onChange) {
        const notify = () => {
            updateVisibleControls();
            if (typeof onChange === "function") onChange();
        };

        const styleCtrl = gui.add(options, "style", STYLE_NAMES).name("Style").onChange(notify);
        markStyleRow(styleCtrl);

        controllerMap.charSet = gui.add(options, "charSet", Object.keys(CHAR_SETS)).name("Char Set").onChange(notify);
        controllerMap.useOriginalColors = gui.add(options, "useOriginalColors").name("Original Colors?").onChange(notify);
        controllerMap.colorBoost = gui.add(options, "colorBoost", 0.5, 2.2, 0.05).name("Color Boost").onChange(notify);
        controllerMap.gamma = gui.add(options, "gamma", 0.5, 2.2, 0.05).name("Gamma").onChange(notify);
        controllerMap.contrast = gui.add(options, "contrast", 0.5, 2.5, 0.05).name("Contrast").onChange(notify);
        controllerMap.videoBgOpacity = gui.add(options, "videoBgOpacity", 0, 0.6, 0.02).name("Cell BG Tint").onChange(notify);
        controllerMap.dotShape = gui.add(options, "dotShape", ["Circle", "Square", "Diamond"]).name("Dot Shape").onChange(notify);
        controllerMap.dotScale = gui.add(options, "dotScale", 0.4, 1.8, 0.05).name("Dot Scale").onChange(notify);
        controllerMap.gridAngle = gui.add(options, "gridAngle", 0, 90, 1).name("Grid Angle").onChange(notify);
        controllerMap.inkOpacity = gui.add(options, "inkOpacity", 0.3, 1.0, 0.05).name("Ink Opacity").onChange(notify);
        controllerMap.blockStyle = gui.add(options, "blockStyle", ["Flat", "Bevel", "LED"]).name("Block Style").onChange(notify);
        controllerMap.blockGap = gui.add(options, "blockGap", 0, 0.45, 0.02).name("Block Gap").onChange(notify);
        controllerMap.blockRadius = gui.add(options, "blockRadius", 0, 0.5, 0.02).name("Block Radius").onChange(notify);
        controllerMap.glowStrength = gui.add(options, "glowStrength", 0, 1.0, 0.05).name("Glow Strength").onChange(notify);
        controllerMap.scanlineStrength = gui.add(options, "scanlineStrength", 0, 0.8, 0.05).name("Scanline Depth").onChange(notify);
        controllerMap.vignette = gui.add(options, "vignette", 0, 0.8, 0.05).name("CRT Vignette").onChange(notify);
        controllerMap.lineThickness = gui.add(options, "lineThickness", 0.5, 3.0, 0.1).name("Line Weight").onChange(notify);
        controllerMap.edgeBoost = gui.add(options, "edgeBoost", 0, 1.5, 0.05).name("Edge Boost").onChange(notify);

        Object.keys(controllerMap).forEach((key) => markStyleRow(controllerMap[key]));
        updateVisibleControls();
    }

    global.ASCIIStyles = {
        STYLE_NAMES,
        CHAR_SETS,
        options,
        getStyle,
        setLocked,
        attachControls,
        render,
    };
})(window);
