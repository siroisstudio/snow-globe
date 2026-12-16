import { generateImage } from "ai";
import sharp from "sharp";
import { PICTURE_MODEL, buildPrompt } from "./picture-style.mjs";

export async function makePicture(subject) {
  const { image } = await generateImage({
    model: PICTURE_MODEL,
    prompt: buildPrompt(subject),
    aspectRatio: "1:1",
  });
  return cutOut(image.uint8Array);
}

// Make the green background transparent: start at the edges and spread inward,
// so green eyes inside the subject are kept. Pink subjects are safe.
export async function cutOut(picture) {
  const { data, info } = await sharp(picture).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width, height } = info;
  const isGreen = (p) => data[p * 4 + 1] - data[p * 4] > 12 && data[p * 4 + 1] - data[p * 4 + 2] > 35;
  const seen = new Uint8Array(width * height);
  const queue = [];
  for (let x = 0; x < width; x++) queue.push(x, (height - 1) * width + x);
  for (let y = 0; y < height; y++) queue.push(y * width, y * width + width - 1);
  while (queue.length) {
    const p = queue.pop();
    if (seen[p] || !isGreen(p)) continue;
    seen[p] = 1;
    data[p * 4 + 3] = 0;
    const x = p % width;
    if (x > 0) queue.push(p - 1);
    if (x < width - 1) queue.push(p + 1);
    if (p >= width) queue.push(p - width);
    if (p < width * (height - 1)) queue.push(p + width);
  }
  // Clear background boxed in between shapes. Only deep greens, so bright green eyes stay.
  for (let p = 0; p < width * height; p++) {
    const [r, g, b] = [data[p * 4], data[p * 4 + 1], data[p * 4 + 2]];
    if (r < 140 && g - r > 30 && g - b > 50) {
      seen[p] = 1;
      data[p * 4 + 3] = 0;
    }
  }

  // Take the green tint off the few pixels along the cut edge.
  for (let p = 0; p < width * height; p++) {
    if (seen[p]) continue;
    const nearCut = [-3, 3, -3 * width, 3 * width, -1, 1, -width, width].some((step) => seen[p + step]);
    if (nearCut) data[p * 4 + 1] = Math.min(data[p * 4 + 1], Math.max(data[p * 4], data[p * 4 + 2]));
  }
  return sharp(data, { raw: info }).trim().png().toBuffer();
}
