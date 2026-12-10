/**
 * spark-lens.ts — turns photos into Spark Lens images: a pixel raster, ordered
 * (Bayer 8×8) dithering, and the six colours of one colorway, like the club's
 * posters and videos.
 *
 *   npm run lens            # every photo in scripts/lens-photos.json
 *   npm run lens -- <out>   # only the entries whose `out` matches
 *
 * Sources are read from the club Nextcloud (SPARK_NEXTCLOUD, default
 * ~/repos/spark/nextcloud); results go to public/media/lens/<out>.png and are
 * committed, so building the site doesn't need the Nextcloud.
 * The PNG holds one pixel per dither cell (400 px wide, 560 for 16:9). CSS scales it up
 * with `image-rendering: pixelated` (.lens in global.css), which keeps the
 * pixels crisp and the files at a few dozen KB.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import sharp from "sharp";
import { COLORWAYS, type ColorwayId } from "../src/data/colorways";
import { ditherIndex } from "../src/lib/club";

interface Entry {
  src: string; // path inside the Nextcloud
  out: string; // file name in public/media/lens, without .png
  colorway: ColorwayId;
  cells?: number; // dither cells across, default 400 (560 for wide crops)
  aspect?: number; // width / height crop, default 4/3
  gamma?: number; // >1 lightens mid-tones, default 1
}

const hexToRgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const luma = ([r, g, b]: number[]) => 0.2126 * r + 0.7152 * g + 0.0722 * b;

export async function lens(input: Buffer | string, e: Omit<Entry, "src" | "out">): Promise<Buffer> {
  const cells = e.cells ?? (e.aspect && e.aspect > 1.5 ? 560 : 400);
  const aspect = e.aspect ?? 4 / 3;
  const w = cells;
  const h = Math.round(cells / aspect);
  // Dark → light, whatever order the chart lists them in
  const palette = COLORWAYS[e.colorway].colors.map(hexToRgb).sort((a, b) => luma(a) - luma(b));
  const n = palette.length;

  const { data } = await sharp(input)
    .rotate()
    .resize(w, h, { fit: "cover", position: "attention" })
    .greyscale()
    .normalise()
    // crisper edges survive the dither better, so faces and objects stay readable
    .sharpen({ sigma: 0.8 })
    .raw()
    .toBuffer({ resolveWithObject: true });

  const out = Buffer.alloc(w * h * 3);
  const gamma = e.gamma ?? 1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const l = Math.pow(data[y * w + x] / 255, 1 / gamma);
      const idx = ditherIndex(l, x, y, n);
      palette[idx].forEach((c, k) => (out[(y * w + x) * 3 + k] = c));
    }
  }
  return sharp(out, { raw: { width: w, height: h, channels: 3 } })
    .png({ palette: true, colours: n, compressionLevel: 9, dither: 0 })
    .toBuffer();
}

async function main() {
  const root = process.env.SPARK_NEXTCLOUD ?? path.join(os.homedir(), "repos/spark/nextcloud");
  const here = path.dirname(new URL(import.meta.url).pathname);
  const entries: Entry[] = JSON.parse(fs.readFileSync(path.join(here, "lens-photos.json"), "utf8"));
  const outDir = path.join(here, "../public/media/lens");
  fs.mkdirSync(outDir, { recursive: true });
  const only = process.argv[2];
  for (const e of entries) {
    if (only && !e.out.includes(only)) continue;
    const src = path.join(root, e.src);
    if (!fs.existsSync(src)) {
      console.error(`missing: ${e.src}`);
      process.exitCode = 1;
      continue;
    }
    const png = await lens(src, e);
    fs.writeFileSync(path.join(outDir, `${e.out}.png`), png);
    console.log(`${e.out}.png  ${e.colorway}  ${(png.length / 1024).toFixed(1)} KB`);
  }
}

if (process.argv[1] && import.meta.url.endsWith(path.basename(process.argv[1]))) main();
