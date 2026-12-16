import { generateImage } from "ai";
import sharp from "sharp";
import { PICTURE_MODEL, buildPrompt } from "./picture-style.mjs";

// The picture model draws whatever it reads, so these words never reach it.
// Without this, asking for a change "inside the snow globe" draws a second globe.
export const scrub = (text) =>
  text
    .replace(/\b(inside|in|into|within|of)\s+(the|a|this|my)\s+snow[\s-]?globe\b/gi, "")
    .replace(/\b(in|on) (the )?(fresh |deep )?snow\b/gi, "")
    .replace(/\bsnow[\s-]?globes?\b|\b(glass )?(globe|dome)s?\b/gi, "")
    .replace(/\s+([,.])/g, "$1")
    .replace(/\s{2,}/g, " ")
    .trim();

export async function makePicture(subject) {
  // If the background can't be removed cleanly, draw once more rather than show it.
  for (let attempt = 0; attempt < 2; attempt++) {
    const { image } = await generateImage({
      model: PICTURE_MODEL,
      prompt: buildPrompt(scrub(subject)),
      aspectRatio: "1:1",
    });
    const png = await cutOut(image.uint8Array);
    if (png) return png;
  }
  throw new Error("The background could not be removed");
}

// Removes the background by its own color, sampled from the edges, so it works even
// when the model paints a different shade than asked. Returns null if it can't.
export async function cutOut(picture) {
  const { data, info } = await sharp(picture).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width, height } = info;
  const edge = [];
  for (let x = 0; x < width; x++) edge.push(x, (height - 1) * width + x);
  for (let y = 0; y < height; y++) edge.push(y * width, y * width + width - 1);

  const median = (channel) => edge.map((p) => data[p * 4 + channel]).sort((a, b) => a - b)[edge.length >> 1];
  const back = [median(0), median(1), median(2)];
  // A white or grey background can't be told apart from a grey subject.
  if (Math.max(...back) - Math.min(...back) < 70) return null;

  // Compare hue rather than brightness, so shadows on the background match too.
  const hue = (r, g, b) => [r / (r + g + b + 1), g / (r + g + b + 1), b / (r + g + b + 1)];
  const target = hue(...back);
  const distance = (p) => {
    const h = hue(data[p * 4], data[p * 4 + 1], data[p * 4 + 2]);
    return Math.hypot(h[0] - target[0], h[1] - target[1], h[2] - target[2]);
  };

  // Deep green, which includes shadows the model paints on a green background.
  const isGreen = (p) => {
    const [r, g, b] = [data[p * 4], data[p * 4 + 1], data[p * 4 + 2]];
    // Covers bright, shadowed, and olive greens. Creams and yellow eyes have more red.
    return back[1] > back[0] && g - r > 10 && g > r * 1.07 && g - b > 45;
  };

  // Visits every touching pixel that passes the test, starting from the given ones.
  const spread = (starts, test, visited) => {
    const found = [];
    const queue = [...starts];
    while (queue.length) {
      const p = queue.pop();
      if (visited[p] || !test(p)) continue;
      visited[p] = 1;
      found.push(p);
      const x = p % width;
      if (x > 0) queue.push(p - 1);
      if (x < width - 1) queue.push(p + 1);
      if (p >= width) queue.push(p - width);
      if (p < width * (height - 1)) queue.push(p + width);
    }
    return found;
  };

  const seen = new Uint8Array(width * height);
  spread(edge, (p) => distance(p) < 0.1 || isGreen(p), seen);
  // Background boxed in between shapes. Large patches only, so green eyes stay.
  for (let p = 0; p < width * height; p++) if (!seen[p] && distance(p) < 0.06) seen[p] = 1;
  const checked = seen.slice();
  for (let p = 0; p < width * height; p++) {
    const patch = spread([p], isGreen, checked);
    if (patch.length > width * height * 0.006) for (const q of patch) seen[q] = 1;
  }
  // Tiny floating bits, such as stars or confetti, are not the subject.
  const grouped = seen.slice();
  for (let p = 0; p < width * height; p++) {
    const bit = spread([p], (q) => !seen[q], grouped);
    if (bit.length < width * height * 0.003) for (const q of bit) seen[q] = 1;
  }

  let removed = 0;
  for (let p = 0; p < width * height; p++) {
    if (seen[p]) {
      data[p * 4 + 3] = 0;
      removed++;
      continue;
    }
    // Take the background tint off the few pixels along the cut edge.
    const nearCut = [-3, 3, -3 * width, 3 * width, -1, 1, -width, width].some((step) => seen[p + step]);
    if (nearCut && back[1] > back[0] && back[1] > back[2]) {
      data[p * 4 + 1] = Math.min(data[p * 4 + 1], Math.max(data[p * 4], data[p * 4 + 2]));
    }
  }
  // Too little removed means scenery or a frame filled the picture.
  if (removed < width * height * 0.15) return null;
  return sharp(data, { raw: info }).trim().png().toBuffer();
}
