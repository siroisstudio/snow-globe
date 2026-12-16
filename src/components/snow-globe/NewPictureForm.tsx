"use client";

import { useRef, useState } from "react";
import { DEFAULT_LOOK } from "@/lib/picture-style.mjs";

// DRAFT words for every state. Edit them here.
const COPY = {
  title: "New picture",
  describe: "Describe it",
  keep: "Keep the current subject",
  placeholder: "A red sled with a striped blanket",
  photo: "Or upload a photo",
  removePhoto: "Remove photo",
  passcode: "Class passcode",
  privacy: "Your photo is sent to an AI service to be described. JPG, PNG, or WebP.",
  submit: "Make picture",
  loading: "Cutting the paper… this can take up to a minute.",
  done: "Done. Your picture is in the globe.",
  close: "Close",
  errors: {
    empty: "Add a description or a photo first.",
    photoType: "That file type won't work. Try a JPG, PNG, or WebP photo.",
    photoSize: "That photo is too large. Try a smaller one.",
    busy: "Too many requests right now. Wait a minute, then try again.",
    passcode: "That passcode didn't match. Check it and try again.",
    notSetUp: "New pictures aren't switched on yet.",
    failed: "The picture didn't come through. Try again.",
  },
};

type ErrorCode = keyof typeof COPY.errors;

// The live site asks for the passcode. Your own computer doesn't.
const NEEDS_PASSCODE = process.env.NODE_ENV === "production";

// Shrinks a photo in the browser so it uploads anywhere. This also drops location details.
async function shrink(photo: File) {
  const bitmap = await createImageBitmap(photo);
  const scale = Math.min(1, 1280 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const context = canvas.getContext("2d")!;
  context.fillStyle = "#fff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject()), "image/jpeg", 0.85),
  );
}

const field =
  "w-full rounded border border-[#5b7d9c] bg-[#07182e] p-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-[#ffc061]";

export function NewPictureForm({
  onPicture,
  onClose,
}: {
  onPicture: (src: string) => void;
  onClose: () => void;
}) {
  const [status, setStatus] = useState<"idle" | "loading" | "done">("idle");
  const [error, setError] = useState<ErrorCode | null>(null);
  // What the subject now in the globe looks like, so it can be drawn again.
  const [look, setLook] = useState<string>(DEFAULT_LOOK);

  const photoInput = useRef<HTMLInputElement>(null);
  const [hasPhoto, setHasPhoto] = useState(false);

  function removePhoto() {
    const input = photoInput.current!;
    input.value = "";
    setHasPhoto(false);
    setError(null);
    input.focus();
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const photo = data.get("photo") as File;
    const keep = data.has("keep");
    if (keep) data.set("keep", look);
    if (!String(data.get("description")).trim() && !photo.size && !keep) return setError("empty");

    setError(null);
    setStatus("loading");
    if (photo.size) {
      try {
        data.set("photo", await shrink(photo), "photo.jpg");
      } catch {
        setStatus("idle");
        return setError("photoType");
      }
    }
    try {
      const response = await fetch("/api/picture", { method: "POST", body: data });
      const result = await response.json();
      if (!response.ok) {
        setStatus("idle");
        return setError(result.error in COPY.errors ? result.error : "failed");
      }
      onPicture(result.image);
      if (!keep) setLook(result.look);
      // The photo has been used. Clear it so it isn't sent again by accident.
      photoInput.current!.value = "";
      setHasPhoto(false);
      setStatus("done");
    } catch {
      setStatus("idle");
      setError("failed");
    }
  }

  return (
    <form
      onSubmit={submit}
      aria-label={COPY.title}
      className="absolute right-3 top-3 z-10 flex max-h-[calc(100%-6rem)] w-[min(20rem,calc(100%-1.5rem))] flex-col gap-3 overflow-auto rounded-md border border-[#5b7d9c] bg-[#0c2038] p-4 shadow-[0_12px_30px_#030d1c]"
    >
      <div className="flex items-center justify-between">
        <h2 className="font-bold">{COPY.title}</h2>
        <button type="button" onClick={onClose} className="rounded px-2 text-sm underline">
          {COPY.close}
        </button>
      </div>
      <label className="flex flex-col gap-1 text-sm">
        {COPY.describe}
        <textarea name="description" rows={3} maxLength={300} placeholder={COPY.placeholder} className={field} />
      </label>
      <label className="flex min-h-6 items-center gap-2 text-sm">
        <input type="checkbox" name="keep" className="h-4 w-4 accent-[#ffc061]" />
        {COPY.keep}
      </label>
      <label className="flex flex-col gap-1 text-sm">
        {COPY.photo}
        <input
          ref={photoInput}
          type="file"
          name="photo"
          accept="image/jpeg,image/png,image/webp"
          onChange={(event) => setHasPhoto(event.target.files!.length > 0)}
          className={field}
        />
      </label>
      {hasPhoto && (
        <button type="button" onClick={removePhoto} className="-mt-2 min-h-6 self-start rounded text-sm underline">
          {COPY.removePhoto}
        </button>
      )}
      <p className="text-xs text-[#c0d9ea]">{COPY.privacy}</p>
      {NEEDS_PASSCODE && (
        <label className="flex flex-col gap-1 text-sm">
          {COPY.passcode}
          <input type="password" name="passcode" autoComplete="off" required className={field} />
        </label>
      )}
      <button
        type="submit"
        disabled={status === "loading"}
        className="min-h-11 rounded bg-[#ffc061] font-bold text-[#07182e] hover:bg-[#ffd48f] disabled:opacity-60"
      >
        {COPY.submit}
      </button>
      <p aria-live="polite" className="text-sm">
        {error ? COPY.errors[error] : status === "loading" ? COPY.loading : status === "done" ? COPY.done : ""}
      </p>
    </form>
  );
}
