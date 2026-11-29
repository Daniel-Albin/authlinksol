"use client";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { removePhotoAction, uploadPhotoAction } from "@/app/dashboard/actions";
import { buttonStyles } from "./ui";

/** Shrinks a photo to at most 1600px on its long side, as WebP (JPEG where WebP isn't supported). */
async function shrink(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  const encode = (type: string, q: number) => new Promise<Blob | null>((r) => canvas.toBlob(r, type, q));
  for (const q of [0.85, 0.7, 0.55]) {
    let blob = await encode("image/webp", q);
    if (!blob || blob.type !== "image/webp") blob = await encode("image/jpeg", q);
    if (blob && blob.size <= 880_000) return blob;
  }
  throw new Error("too large");
}

export function PhotoUpload({ productId, current, name }: { productId: string; current: string | null; name: string }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  async function onPick(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setError(null);
    let blob: Blob;
    try {
      blob = await shrink(file);
    } catch {
      setError("That file couldn’t be read as a photo. Try a JPG or PNG.");
      return;
    }
    const fd = new FormData();
    fd.set("productId", productId);
    fd.set("photo", blob, blob.type === "image/webp" ? "photo.webp" : "photo.jpg");
    start(async () => {
      const res = await uploadPhotoAction(fd);
      if (res.error) setError(res.error);
      else router.refresh();
    });
  }

  return (
    <div className="grid gap-4 sm:grid-cols-[14rem_minmax(0,1fr)] sm:items-start">
      <div className="aspect-[4/3] overflow-hidden rounded-xl border border-line bg-surface">
        {current ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={current} alt={name} className="size-full object-cover" />
        ) : (
          <div className="grid size-full place-items-center px-4 text-center text-sm text-muted">No photo yet</div>
        )}
      </div>
      <div className="grid gap-3">
        <p className="max-w-[46ch] text-[15px] text-ink-soft">Shoppers see this right under the result, so they can check it matches what&rsquo;s in their hand. Use a clear photo of the whole product.</p>
        <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" onChange={onPick} className="hidden" aria-label="Choose a product photo" />
        <div className="flex flex-wrap gap-3">
          <button type="button" disabled={pending} onClick={() => input.current?.click()} className={buttonStyles.secondary}>
            {pending ? "Uploading…" : current ? "Replace photo" : "Add a photo"}
          </button>
          {current && !pending && (
            <button
              type="button"
              onClick={() => {
                const fd = new FormData();
                fd.set("productId", productId);
                start(async () => {
                  await removePhotoAction(fd);
                  router.refresh();
                });
              }}
              className="text-sm text-muted transition-colors hover:text-danger"
            >
              Remove photo
            </button>
          )}
        </div>
        {error && <p className="text-sm text-danger">{error}</p>}
      </div>
    </div>
  );
}
