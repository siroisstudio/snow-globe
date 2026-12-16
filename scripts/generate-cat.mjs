// Draws one picture in the saved style. Run from the project folder:
//   node --env-file=.env.local scripts/generate-cat.mjs
// The style lives in src/lib/picture-style.mjs. Change only SUBJECT here.
import { readFile, writeFile } from "node:fs/promises";
import { cutOut, makePicture } from "../src/lib/make-picture.mjs";

const SUBJECT = `Elliot, a very fluffy long-haired cat sitting upright. Mostly soft grey fur with
a slight brown tint and faint tabby stripes, a shaggy grey-brown ruff on the chest, a big bushy darker
tail curling up high, large ears with pale tufts, olive-green eyes, dusty-pink nose, cream
chin, long white whiskers, no collar.`;

// Pass a saved picture as an argument to redo only the cut-out, without a new image.
const png = process.argv[2] ? await cutOut(await readFile(process.argv[2])) : await makePicture(SUBJECT);
if (!png) throw new Error("The background could not be removed");
await writeFile("public/scene/cat.png", png);
console.log("Saved public/scene/cat.png");
