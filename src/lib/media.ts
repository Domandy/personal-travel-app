import { exifDateTime, localDayTime, type MemoryKind } from "../../shared/memories";

export interface PreparedFile {
  file: File;
  kind: Exclude<MemoryKind, "note">;
  /** Object URL for previews; revoke when done. */
  preview: string;
  day: string;
  time: string | null;
}

export const kindOf = (f: File): PreparedFile["kind"] | null =>
  f.type.startsWith("image/") ? "photo" : f.type.startsWith("video/") ? "video" : /\.(heic|heif)$/i.test(f.name) ? "photo" : null;

/**
 * When a file was taken, in the trip's local time. Photos use the camera's
 * EXIF time (already local); anything else falls back to the file's date.
 */
export async function takenAt(file: File, timeZone: string | null): Promise<{ day: string; time: string | null }> {
  if (file.type === "image/jpeg" || /\.jpe?g$/i.test(file.name)) {
    try {
      const head = await file.slice(0, 256 * 1024).arrayBuffer();
      const exif = exifDateTime(head);
      if (exif) return exif;
    } catch {
      /* fall through */
    }
  }
  return localDayTime(file.lastModified || Date.now(), timeZone);
}

const THUMB = 640;

function canvasBlob(canvas: HTMLCanvasElement): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob((b) => resolve(b), "image/jpeg", 0.8));
}

function drawScaled(src: CanvasImageSource, w: number, h: number) {
  const scale = Math.min(1, THUMB / Math.max(w, h));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(w * scale));
  canvas.height = Math.max(1, Math.round(h * scale));
  canvas.getContext("2d")!.drawImage(src, 0, 0, canvas.width, canvas.height);
  return canvas;
}

export interface Derived {
  thumb: Blob | null;
  width: number | null;
  height: number | null;
  durationSec: number | null;
}

/** Makes a small JPEG for the grid, and reads size and length. Formats the browser can't decode get no thumbnail. */
export async function derive(p: PreparedFile): Promise<Derived> {
  if (p.kind === "photo") {
    try {
      const bmp = await createImageBitmap(p.file, { imageOrientation: "from-image" });
      const out = { thumb: await canvasBlob(drawScaled(bmp, bmp.width, bmp.height)), width: bmp.width, height: bmp.height, durationSec: null };
      bmp.close();
      return out;
    } catch {
      return { thumb: null, width: null, height: null, durationSec: null };
    }
  }
  return videoFrame(p.preview);
}

function videoFrame(url: string): Promise<Derived> {
  return new Promise((resolve) => {
    const v = document.createElement("video");
    v.muted = true;
    v.playsInline = true;
    v.preload = "auto";
    const fail = () => resolve({ thumb: null, width: null, height: null, durationSec: Number.isFinite(v.duration) ? v.duration : null });
    const timer = setTimeout(fail, 8000);
    v.onerror = () => (clearTimeout(timer), fail());
    v.onloadedmetadata = () => {
      v.currentTime = Math.min(0.5, (v.duration || 1) / 2);
    };
    v.onseeked = async () => {
      clearTimeout(timer);
      try {
        const thumb = await canvasBlob(drawScaled(v, v.videoWidth, v.videoHeight));
        resolve({ thumb, width: v.videoWidth, height: v.videoHeight, durationSec: v.duration });
      } catch {
        fail();
      }
    };
    v.src = url;
  });
}

export function formatDuration(sec: number | null | undefined): string {
  if (sec == null || !Number.isFinite(sec)) return "";
  const s = Math.round(sec);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}
