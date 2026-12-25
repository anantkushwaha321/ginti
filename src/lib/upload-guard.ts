/** File upload verification: size cap + MIME allowlist + binary magic-byte inspection */

export const MAX_LOGO_BYTES = 2 * 1024 * 1024; // 2 MB
export const ALLOWED_IMAGE_MIMES = new Set(["image/png", "image/jpeg", "image/webp"]);

export function detectImageSignature(bytes: Uint8Array): "image/png" | "image/jpeg" | "image/webp" | null {
  if (bytes.length < 12) return null;

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return "image/png";
  }

  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return "image/jpeg";
  }

  // WebP: RIFF....WEBP
  if (
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return "image/webp";
  }

  return null;
}

export async function validateUploadedImageFile(
  file: File
): Promise<{ ok: true; mime: "image/png" | "image/jpeg" | "image/webp" } | { ok: false; error: string }> {
  if (!file || file.size === 0) {
    return { ok: false, error: "File is empty." };
  }
  if (file.size > MAX_LOGO_BYTES) {
    return { ok: false, error: "File exceeds the 2 MB maximum size limit." };
  }
  if (!ALLOWED_IMAGE_MIMES.has(file.type)) {
    return { ok: false, error: "Only PNG, JPEG, and WebP images are allowed (SVG blocked)." };
  }

  const head = new Uint8Array(await file.slice(0, 16).arrayBuffer());
  const detected = detectImageSignature(head);
  if (!detected || detected !== file.type) {
    return { ok: false, error: "File content signature does not match a valid PNG, JPEG, or WebP image." };
  }

  return { ok: true, mime: detected };
}
