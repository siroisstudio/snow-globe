import { generateText } from "ai";
import sharp from "sharp";
import { makePicture } from "@/lib/make-picture.mjs";
import { PHOTO_MODEL, PHOTO_TO_WORDS } from "@/lib/picture-style.mjs";

const MAX_PHOTO_BYTES = 10 * 1024 * 1024;
const PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp"];
const MAX_TEXT = 300;

const fail = (code: string, status: number) => Response.json({ error: code }, { status });

export async function POST(request: Request) {
  // Each picture spends your AI credit, so this only runs on your own computer.
  if (process.env.NODE_ENV === "production") return fail("localOnly", 403);
  // Refuse requests sent by other websites open in your browser.
  if (request.headers.get("sec-fetch-site") === "cross-site") return fail("failed", 403);

  try {
    const form = await request.formData();
    const description = String(form.get("description") ?? "").trim().slice(0, MAX_TEXT);
    const photo = form.get("photo");
    let subject = description;

    if (photo instanceof File && photo.size > 0) {
      if (!PHOTO_TYPES.includes(photo.type)) return fail("photoType", 400);
      if (photo.size > MAX_PHOTO_BYTES) return fail("photoSize", 400);
      // Shrinking also removes hidden photo details, such as location.
      const small = await sharp(Buffer.from(await photo.arrayBuffer()))
        .rotate()
        .resize(1024, 1024, { fit: "inside", withoutEnlargement: true })
        .jpeg()
        .toBuffer();
      const { text } = await generateText({
        model: PHOTO_MODEL,
        maxOutputTokens: 200,
        messages: [
          {
            role: "user",
            content: [
              { type: "text", text: PHOTO_TO_WORDS },
              { type: "file", mediaType: "image/jpeg", data: small },
            ],
          },
        ],
      });
      subject = [text.trim().slice(0, 600), description && `Also: ${description}`]
        .filter(Boolean)
        .join(" ");
    }

    if (!subject) return fail("empty", 400);
    const png = await makePicture(subject);
    return Response.json({ image: `data:image/png;base64,${png.toString("base64")}`, subject });
  } catch (error) {
    console.error("Picture failed", error);
    const status = (error as { statusCode?: number }).statusCode;
    return status === 429 ? fail("busy", 429) : fail("failed", 500);
  }
}
