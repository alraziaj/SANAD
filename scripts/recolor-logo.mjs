// Produces the Open Graph + Twitter link-preview images from a colored source.
// The site logo (public/al-tamayoz-logo.png) is NEVER touched here — only:
//
//   1. src/app/opengraph-image.png  (1200x1200 square for WhatsApp/social)
//   2. src/app/twitter-image.png    (copy of the OG image)
//
// Source stays pristine at scripts/al-tamayoz-logo-colored.png — NEVER write
// to that file.
//
// Run with:  node scripts/recolor-logo.mjs

import sharp from "sharp";
import { mkdirSync, copyFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, "..");

// ─── tweakable knobs ─────────────────────────────────────────────────────────
const AL_SHIFT_Y_RATIO = 0;       // how far to nudge "AL" down (fraction of H)
const AL_Y_RATIO = 0.78;          // top of the "AL" box; must sit BELOW the
                                  // Arabic "ي" dots and "ز" tail (end ≈ 0.745)
                                  // and ABOVE the "AL" text (starts ≈ 0.82).
const AL_X_RATIO = 0.22;          // right edge of the "AL" box (fraction of W)
const OG_SIZE = 1200;             // OG/Twitter canvas size (square)
const OG_BG = "#214083";          // navy background
const OG_LOGO_WIDTH_RATIO = 0.65; // logo width vs canvas
const YELLOW = { r: 0xf5, g: 0xc5, b: 0x18 };
// ────────────────────────────────────────────────────────────────────────────

const colouredSrc = join(ROOT, "scripts", "al-tamayoz-logo-colored.png");
const ogOut = join(ROOT, "src", "app", "opengraph-image.png");
const twitterOut = join(ROOT, "src", "app", "twitter-image.png");

/**
 * Recolour an RGBA raw buffer in place: navy-blue pixels in the "AL" box
 * become yellow and are shifted down by AL_SHIFT_Y_RATIO * H; other navy-blue
 * pixels (the Arabic "التميز") become white.
 */
function recolorAndShift(data, W, H, C) {
  const alYMin = H * AL_Y_RATIO;
  const alXMax = W * AL_X_RATIO;
  const shiftY = Math.round(H * AL_SHIFT_Y_RATIO);

  const alSources = [];
  for (let i = 0; i < data.length; i += C) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const a = data[i + 3];
    const isBlue = b > r + 30 && b > g + 15 && r < 140 && g < 150;
    if (!isBlue) continue;
    const px = (i / C) % W;
    const py = Math.floor(i / C / W);
    if (py >= alYMin && px <= alXMax) {
      alSources.push({ px, py, a });
      data[i] = 0;
      data[i + 1] = 0;
      data[i + 2] = 0;
      data[i + 3] = 0;
    } else {
      data[i] = 255;
      data[i + 1] = 255;
      data[i + 2] = 255;
    }
  }

  for (const p of alSources) {
    const newY = p.py + shiftY;
    if (newY < 0 || newY >= H) continue;
    const idx = (newY * W + p.px) * C;
    data[idx] = YELLOW.r;
    data[idx + 1] = YELLOW.g;
    data[idx + 2] = YELLOW.b;
    data[idx + 3] = p.a;
  }
}

const ogLogoW = Math.round(OG_SIZE * OG_LOGO_WIDTH_RATIO);
const og = await sharp(colouredSrc)
  .resize({ width: ogLogoW })
  .ensureAlpha()
  .raw()
  .toBuffer({ resolveWithObject: true });
recolorAndShift(og.data, og.info.width, og.info.height, og.info.channels);
const ogLogoBuffer = await sharp(og.data, {
  raw: {
    width: og.info.width,
    height: og.info.height,
    channels: og.info.channels,
  },
})
  .png()
  .toBuffer();

mkdirSync(dirname(ogOut), { recursive: true });
await sharp({
  create: {
    width: OG_SIZE,
    height: OG_SIZE,
    channels: 4,
    background: OG_BG,
  },
})
  .composite([
    {
      input: ogLogoBuffer,
      top: Math.round((OG_SIZE - og.info.height) / 2),
      left: Math.round((OG_SIZE - og.info.width) / 2),
    },
  ])
  .png()
  .toFile(ogOut);

copyFileSync(ogOut, twitterOut);

console.log(`Wrote ${ogOut}     (${OG_SIZE}x${OG_SIZE})`);
console.log(`Wrote ${twitterOut} (copy of OG)`);
