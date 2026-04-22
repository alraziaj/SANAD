// One-off script: generates the square Open Graph preview image used when
// links are shared on WhatsApp / social platforms. Background is brand
// navy (#214083) with the Altamayoz white logo centered on top.
//
// Run with:  node scripts/generate-og-image.mjs

import sharp from "sharp";
import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, "..");

const SIZE = 1200;
const BG = { r: 0x21, g: 0x40, b: 0x83, alpha: 1 };
const YELLOW = { r: 0xf5, g: 0xc5, b: 0x18 };
const LOGO_WIDTH_RATIO = 0.5;

// Uses the colored source so yellow accents (plane, swoosh, "TAMAYOZ") keep
// their brand yellow. Navy-blue pixels become white for the Arabic "التميز",
// except the "AL" glyph in the bottom-left which is repainted yellow so it
// matches "TAMAYOZ".
const logoSrc = join(ROOT, "public", "al-tamayoz-logo.png");
const outFile = join(ROOT, "src", "app", "opengraph-image.png");

const { data, info } = await sharp(logoSrc)
  .resize({ width: Math.round(SIZE * LOGO_WIDTH_RATIO) })
  .ensureAlpha()
  .raw()
  .toBuffer({ resolveWithObject: true });

// Bottom-left box that contains the "AL" glyph (not "التميز"): below ~70% of
// the logo height and within the left ~22% of the width.
const AL_Y = info.height * 0.7;
const AL_X = info.width * 0.22;

for (let i = 0; i < data.length; i += 4) {
  const r = data[i];
  const g = data[i + 1];
  const b = data[i + 2];
  // Navy-blue brand ink sits roughly at (33, 64, 131).
  const isBlue = b > r + 30 && b > g + 15 && r < 140 && g < 150;
  if (!isBlue) continue;
  const px = (i / 4) % info.width;
  const py = Math.floor(i / 4 / info.width);
  if (py >= AL_Y && px <= AL_X) {
    data[i] = YELLOW.r;
    data[i + 1] = YELLOW.g;
    data[i + 2] = YELLOW.b;
  } else {
    data[i] = 255;
    data[i + 1] = 255;
    data[i + 2] = 255;
  }
}

const lw = info.width;
const lh = info.height;
const logoBuffer = await sharp(data, {
  raw: { width: lw, height: lh, channels: info.channels },
})
  .png()
  .toBuffer();
const left = Math.round((SIZE - lw) / 2);
const top = Math.round((SIZE - lh) / 2);

mkdirSync(dirname(outFile), { recursive: true });

await sharp({
  create: { width: SIZE, height: SIZE, channels: 4, background: BG },
})
  .composite([{ input: logoBuffer, top, left }])
  .png()
  .toFile(outFile);

console.log(`Wrote ${outFile}  (${SIZE}x${SIZE}, logo ${lw}x${lh})`);
