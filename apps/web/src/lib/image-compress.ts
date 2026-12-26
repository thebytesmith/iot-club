const MAX_DIMENSION = 1600;
const QUALITY = 0.85;

/**
 * Client-side image resize/compression (max 1600px, WebP/JPEG) when supported
 * by the browser canvas API. Falls back to the original file if canvas is
 * unavailable or compression does not reduce size. Server-side validation
 * remains authoritative.
 */
export async function compressImageFile(file: File): Promise<File> {
  if (
    typeof document === "undefined" ||
    typeof createImageBitmap !== "function"
  ) {
    return file;
  }

  try {
    const bitmap = await createImageBitmap(file);
    const { width, height } = bitmap;
    const scale = Math.min(1, MAX_DIMENSION / Math.max(width, height));
    const targetW = Math.max(1, Math.round(width * scale));
    const targetH = Math.max(1, Math.round(height * scale));

    const canvas = document.createElement("canvas");
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      bitmap.close();
      return file;
    }
    ctx.drawImage(bitmap, 0, 0, targetW, targetH);
    bitmap.close();

    const targetMime =
      file.type === "image/png" ? "image/webp" : "image/jpeg";
    const blob = await new Promise<Blob | null>((resolve) => {
      canvas.toBlob(resolve, targetMime, QUALITY);
    });
    if (!blob || blob.size >= file.size) {
      return file;
    }
    const ext = targetMime === "image/webp" ? "webp" : "jpg";
    const base = file.name.replace(/\.[^.]+$/, "") || "upload";
    return new File([blob], `${base}.${ext}`, { type: targetMime });
  } catch {
    return file;
  }
}
