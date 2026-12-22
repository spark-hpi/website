/**
 * spark-lens.ts — turns photos into Spark Lens images: the photo in the tones
 * of one colorway (a smooth gradient map from its darkest to its lightest
 * colour), like the club's posters and videos, without any dithering.
 *
 *   npm run lens            # every photo in scripts/lens-photos.json
 *   npm run lens -- <out>   # only the entries whose `out` matches
 *
 * Sources are read from the club Nextcloud (SPARK_NEXTCLOUD, default
 * ~/repos/spark/nextcloud); results go to public/media/lens/<out>.webp and are
 * committed, so building the site doesn't need the Nextcloud.
 * The WebP is 1200 px wide (1600 for 16:9 crops), enough for the widest place
 * it is shown on a 2× screen.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import sharp from "sharp";
import { COLORWAYS, type ColorwayId } from "../src/data/colorways";

interface Entry {
  src: string; // path inside the Nextcloud
  out: string; // file name in public/media/lens, without .webp
  colorway: ColorwayId;
  width?: number; // output width in px, default 1200 (1600 for wide crops)
  aspect?: number; // width / height crop, default 4/3
  gamma?: number; // >1 lightens mid-tones, default 1
  position?: string; // where the crop sits, as sharp's resize position ("north", "centre", …), default "attention"
}

const hexToRgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const luma = ([r, g, b]: number[]) => 0.2126 * r + 0.7152 * g + 0.0722 * b;

/** 256-entry lookup: grey level → colour, linear between the palette's colours sorted dark → light. */
export function gradientMap(colors: readonly string[]): number[][] {
  const palette = colors.map(hexToRgb).sort((a, b) => luma(a) - luma(b));
  const steps = palette.length - 1;
  return Array.from({ length: 256 }, (_, v) => {
    const t = (v / 255) * steps;
    const i = Math.min(Math.floor(t), steps - 1);
    const f = t - i;
    return palette[i].map((c, k) => Math.round(c + (palette[i + 1][k] - c) * f));
  });
}

export async function lens(input: Buffer | string, e: Omit<Entry, "src" | "out">): Promise<Buffer> {
  const aspect = e.aspect ?? 4 / 3;
  const w = e.width ?? (aspect > 1.5 ? 1600 : 1200);
  const h = Math.round(w / aspect);
  const map = gradientMap(COLORWAYS[e.colorway].colors);
  const gamma = e.gamma ?? 1;
  const lut = map.map((_, v) => map[Math.round(255 * Math.pow(v / 255, 1 / gamma))]);

  const { data } = await sharp(input)
    .rotate()
    .resize(w, h, { fit: "cover", position: e.position ?? "attention" })
    .greyscale()
    .normalise()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const out = Buffer.alloc(w * h * 3);
  for (let p = 0; p < w * h; p++) {
    const c = lut[data[p]];
    out[p * 3] = c[0];
    out[p * 3 + 1] = c[1];
    out[p * 3 + 2] = c[2];
  }
  return sharp(out, { raw: { width: w, height: h, channels: 3 } })
    .webp({ quality: 80, effort: 6 })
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
    fs.writeFileSync(path.join(outDir, `${e.out}.webp`), png);
    console.log(`${e.out}.webp  ${e.colorway}  ${(png.length / 1024).toFixed(1)} KB`);
  }
}

if (process.argv[1] && import.meta.url.endsWith(path.basename(process.argv[1]))) main();
