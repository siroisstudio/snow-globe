"use client";

import { useState } from "react";

// DRAFT words for every state. Edit them here.
const COPY = {
  title: "New picture",
  describe: "Describe it",
  placeholder: "A red sled with a striped blanket",
  photo: "Or upload a photo",
  privacy: "Your photo is sent to an AI service to be described. JPG, PNG, or WebP.",
  submit: "Make picture",
  loading: "Cutting the paper… this can take up to a minute.",
  done: "Done. Your picture is in the globe.",
  close: "Close",
  errors: {
    empty: "Add a description or a photo first.",
    photoType: "That file type won't work. Try a JPG, PNG, or WebP photo.",
    photoSize: "That photo is too large. Choose one under 10 MB.",
    busy: "Too many requests right now. Wait a minute, then try again.",
    localOnly: "New pictures only work on the local version for now.",
    failed: "The picture didn't come through. Try again.",
  },
};

type ErrorCode = keyof typeof COPY.errors;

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

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const photo = data.get("photo") as File;
    if (!String(data.get("description")).trim() && !photo.size) return setError("empty");

    setError(null);
    setStatus("loading");
    try {
      const response = await fetch("/api/picture", { method: "POST", body: data });
      const result = await response.json();
      if (!response.ok) {
        setStatus("idle");
        return setError(result.error in COPY.errors ? result.error : "failed");
      }
      onPicture(result.image);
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
      <label className="flex flex-col gap-1 text-sm">
        {COPY.photo}
        <input type="file" name="photo" accept="image/jpeg,image/png,image/webp" className={field} />
      </label>
      <p className="text-xs text-[#c0d9ea]">{COPY.privacy}</p>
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
