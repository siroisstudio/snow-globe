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

// Make the pink background transparent: start at the edges and spread inward,
// so pink ears and noses inside the subject are kept.
export async function cutOut(picture) {
  const { data, info } = await sharp(picture).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width, height } = info;
  const isPink = (p) => data[p * 4] - data[p * 4 + 1] > 50 && data[p * 4 + 2] - data[p * 4 + 1] > 12;
  const seen = new Uint8Array(width * height);
  const queue = [];
  for (let x = 0; x < width; x++) queue.push(x, (height - 1) * width + x);
  for (let y = 0; y < height; y++) queue.push(y * width, y * width + width - 1);
  while (queue.length) {
    const p = queue.pop();
    if (seen[p] || !isPink(p)) continue;
    seen[p] = 1;
    data[p * 4 + 3] = 0;
    const x = p % width;
    if (x > 0) queue.push(p - 1);
    if (x < width - 1) queue.push(p + 1);
    if (p >= width) queue.push(p - width);
    if (p < width * (height - 1)) queue.push(p + width);
  }
  return sharp(data, { raw: info }).trim().png().toBuffer();
}
