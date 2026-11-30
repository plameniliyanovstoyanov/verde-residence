// Authoring aid: crops an image region, upscales it and overlays a labelled grid in
// normalised image coordinates (percent), so hotspot vertices can be read off precisely.
// Usage: node scripts/grid-overlay.mjs <image> <out.png> [x0 y0 x1 y1 step]   (all in %)
import sharp from "sharp";

const [input, output, ...rest] = process.argv.slice(2);
const [x0, y0, x1, y1, step] = rest.length ? rest.map(Number) : [0, 0, 100, 100, 5];
const meta = await sharp(input).metadata();
const W = meta.width;
const H = meta.height;
const left = Math.round((x0 / 100) * W);
const top = Math.round((y0 / 100) * H);
const width = Math.round(((x1 - x0) / 100) * W);
const height = Math.round(((y1 - y0) / 100) * H);
const scale = Math.max(0.5, Math.min(4, 1000 / width, 1000 / height));
const outW = Math.round(width * scale);
const outH = Math.round(height * scale);
const lines = [];
const fx = (px) => ((px - x0) / (x1 - x0)) * outW;
const fy = (py) => ((py - y0) / (y1 - y0)) * outH;
for (let v = Math.ceil(x0 / step) * step; v <= x1; v += step) {
  const major = Math.abs(v % (step * 2)) < 1e-6;
  lines.push(`<line x1="${fx(v)}" y1="0" x2="${fx(v)}" y2="${outH}" stroke="${major ? "#ff00ff" : "#00e5ff"}" stroke-width="1" opacity="0.8"/>`);
  lines.push(`<text x="${fx(v) + 2}" y="12" font-size="15" font-family="Arial" fill="#ff00ff">${v.toFixed(1)}</text>`);
}
for (let v = Math.ceil(y0 / step) * step; v <= y1; v += step) {
  const major = Math.abs(v % (step * 2)) < 1e-6;
  lines.push(`<line x1="0" y1="${fy(v)}" x2="${outW}" y2="${fy(v)}" stroke="${major ? "#ff00ff" : "#00e5ff"}" stroke-width="1" opacity="0.8"/>`);
  lines.push(`<text x="2" y="${fy(v) - 2}" font-size="15" font-family="Arial" fill="#ffff00">${v.toFixed(1)}</text>`);
}
const svg = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${outW}" height="${outH}">${lines.join("")}</svg>`);
await sharp(input)
  .extract({ left, top, width, height })
  .resize(outW, outH, { kernel: "lanczos3" })
  .composite([{ input: svg }])
  .png()
  .toFile(output);
console.log(output, `${outW}x${outH}`);
