import { createHash, timingSafeEqual } from "node:crypto";
import { generateText } from "ai";
import sharp from "sharp";
import { makePicture } from "@/lib/make-picture.mjs";
import { PHOTO_MODEL, PHOTO_TO_WORDS, SCENE_WRITER } from "@/lib/picture-style.mjs";

// Vercel rejects requests over about 4.5 MB. The form shrinks photos first.
const MAX_PHOTO_BYTES = 4 * 1024 * 1024;
const PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp"];
const MAX_TEXT = 300;

const fail = (code: string, status: number) => Response.json({ error: code }, { status });

// Compares without revealing, through timing, how close a guess was.
const digest = (value: string) => createHash("sha256").update(value).digest();
const matches = (guess: string, secret: string) => timingSafeEqual(digest(guess), digest(secret));

export async function POST(request: Request) {
  // Refuse requests sent by other websites open in your browser.
  if (request.headers.get("sec-fetch-site") === "cross-site") return fail("failed", 403);

  try {
    const form = await request.formData();
    // Each picture spends your AI credit, so the live site asks for the class passcode.
    // With no passcode saved on Vercel, the live site refuses everyone.
    if (process.env.NODE_ENV === "production") {
      const secret = process.env.PICTURE_PASSCODE?.trim();
      if (!secret) return fail("notSetUp", 403);
      const guess = String(form.get("passcode") ?? "").trim();
      if (!matches(guess, secret)) return fail("passcode", 401);
    }
    const description = String(form.get("description") ?? "").trim().slice(0, MAX_TEXT);
    const photo = form.get("photo");
    // Looks of the subject already in the globe, sent only when "Keep the current subject" is ticked.
    const kept = String(form.get("keep") ?? "").trim().slice(0, 600);
    let look = kept;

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
      look = [kept, text.trim().slice(0, 600)].filter(Boolean).join(" Also: ");
    }

    if (!description && !look) return fail("empty", 400);
    let subject = look;
    if (description) {
      const { text } = await generateText({
        model: PHOTO_MODEL,
        maxOutputTokens: 220,
        instructions: SCENE_WRITER,
        prompt: `REQUEST: ${description}\nCHARACTER: ${look || "none"}`,
      });
      subject = text.trim().slice(0, 800);
    }
    const png = await makePicture(subject);
    return Response.json({
      image: `data:image/png;base64,${png.toString("base64")}`,
      look: look || subject,
    });
  } catch (error) {
    console.error("Picture failed", error);
    const status = (error as { statusCode?: number }).statusCode;
    return status === 429 ? fail("busy", 429) : fail("failed", 500);
  }
}
