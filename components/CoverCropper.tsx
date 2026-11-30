"use client";

import { useRef, useState } from "react";
import ReactCrop, { type PercentCrop } from "react-image-crop";
import "react-image-crop/dist/ReactCrop.css";

/** Output of both "אישור" and "דלג": JPEG at this quality, long side at most this many pixels. */
const OUTPUT_MAX_SIDE = 1600;
const OUTPUT_QUALITY = 0.9;

/** The frame starts on ~90% of the photo, so a seller who doesn't want to crop can confirm at once. */
const INITIAL_CROP: PercentCrop = { unit: "%", x: 5, y: 5, width: 90, height: 90 };
const FULL_CROP: PercentCrop = { unit: "%", x: 0, y: 0, width: 100, height: 100 };

const ARIA_LABELS = {
  cropArea: "אזור החיתוך",
  nwDragHandle: "פינה עליונה שמאלית",
  nDragHandle: "צד עליון",
  neDragHandle: "פינה עליונה ימנית",
  eDragHandle: "צד ימני",
  seDragHandle: "פינה תחתונה ימנית",
  sDragHandle: "צד תחתון",
  swDragHandle: "פינה תחתונה שמאלית",
  wDragHandle: "צד שמאלי",
};

/**
 * Draws the selected part of the (already EXIF-oriented) image onto a canvas and encodes it.
 * Drawing from the <img> element, not the File, keeps the orientation the seller saw.
 */
function renderCrop(img: HTMLImageElement, crop: PercentCrop): Promise<Blob | null> {
  const sx = (crop.x / 100) * img.naturalWidth;
  const sy = (crop.y / 100) * img.naturalHeight;
  const sw = (crop.width / 100) * img.naturalWidth;
  const sh = (crop.height / 100) * img.naturalHeight;
  if (sw < 1 || sh < 1) return Promise.resolve(null);

  const scale = Math.min(1, OUTPUT_MAX_SIDE / Math.max(sw, sh));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(sw * scale));
  canvas.height = Math.max(1, Math.round(sh * scale));
  const ctx = canvas.getContext("2d");
  if (!ctx) return Promise.resolve(null);
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", OUTPUT_QUALITY));
}

/**
 * Crop step for a cover photo. Render it with `key={src}` so a new photo starts with a fresh frame.
 * The caller owns `src` (an object URL) and revokes it.
 */
export default function CoverCropper({
  src,
  retakeLabel,
  onConfirm,
  onRetake,
  onUnreadable,
}: {
  src: string;
  retakeLabel: string;
  /** Called with the cropped JPEG ("אישור") or the full photo re-encoded the same way ("דלג"). */
  onConfirm: (blob: Blob) => void;
  onRetake: () => void;
  /** The browser could not decode the photo (e.g. HEIC outside Safari): the caller uses the original file. */
  onUnreadable: () => void;
}) {
  const imgRef = useRef<HTMLImageElement>(null);
  const [loaded, setLoaded] = useState(false);
  const [crop, setCrop] = useState<PercentCrop>(INITIAL_CROP);
  const [busy, setBusy] = useState(false);

  const finish = async (area: PercentCrop) => {
    const img = imgRef.current;
    if (!img || busy) return;
    setBusy(true);
    let blob: Blob | null = null;
    try {
      blob = await renderCrop(img, area);
    } catch {
      blob = null;
    }
    if (blob) onConfirm(blob);
    else onUnreadable();
  };

  const secondaryBtn =
    "flex-1 min-h-12 px-4 py-3 border border-[#2a2a2a] hover:bg-[#2a2a2a] active:bg-[#333] text-[#a0a0a0] font-medium rounded-2xl transition-colors disabled:opacity-50";

  return (
    <section className="flex flex-col items-center gap-4" aria-label="חיתוך תמונת הכריכה">
      <div className="text-center">
        <h2 className="text-xl font-bold text-[#F0F0F0] mb-1">התאם את המסגרת לכריכה</h2>
        <p className="text-[#888] text-sm">גרור את הפינות והצדדים, או הזז את המסגרת כולה</p>
      </div>

      {/* The crop widget positions its handles with left/top, so keep it LTR inside the RTL page. */}
      <div dir="ltr" className="cover-cropper w-full flex justify-center bg-[#0a0a0a] rounded-2xl p-3 touch-none">
        <ReactCrop
          crop={crop}
          onChange={(_, percent) => setCrop(percent)}
          keepSelection
          minWidth={40}
          minHeight={40}
          ruleOfThirds
          ariaLabels={ARIA_LABELS}
          disabled={!loaded || busy}
          className={loaded ? undefined : "hidden"}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            ref={imgRef}
            src={src}
            alt="תמונת הכריכה לחיתוך"
            className="block max-w-full max-h-[55dvh] w-auto h-auto select-none"
            draggable={false}
            onLoad={() => setLoaded(true)}
            onError={onUnreadable}
          />
        </ReactCrop>
        {!loaded && <div className="w-48 h-64 rounded-xl bg-[#1e1e1e] animate-pulse" />}
      </div>

      <div className="w-full flex flex-col gap-2">
        <button
          type="button"
          onClick={() => finish(crop)}
          disabled={!loaded || busy}
          className="w-full min-h-14 bg-[#F5A623] hover:bg-[#e0941a] active:bg-[#c07f14] disabled:opacity-60 disabled:cursor-not-allowed text-black font-bold py-4 rounded-2xl text-lg transition-colors"
        >
          {busy ? "מעבד..." : "אישור"}
        </button>
        <div className="flex gap-2">
          <button type="button" onClick={onRetake} disabled={busy} className={secondaryBtn}>
            {retakeLabel}
          </button>
          <button type="button" onClick={() => finish(FULL_CROP)} disabled={!loaded || busy} className={secondaryBtn}>
            דלג
          </button>
        </div>
      </div>
    </section>
  );
}
