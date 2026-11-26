// On-device QR decoding, to catch "quishing" (scam links hidden in QR codes).
import jsQR from "jsqr";

/** Returns the decoded text of a QR code in the bitmap, or null. Tries full size, then smaller. */
export function decodeQR(bitmap) {
  for (const max of [1600, 900, 500]) {
    const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
    const c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(bitmap.width * scale));
    c.height = Math.max(1, Math.round(bitmap.height * scale));
    const ctx = c.getContext("2d", { willReadFrequently: true });
    ctx.drawImage(bitmap, 0, 0, c.width, c.height);
    const { data, width, height } = ctx.getImageData(0, 0, c.width, c.height);
    const hit = jsQR(data, width, height, { inversionAttempts: "attemptBoth" });
    if (hit?.data) return hit.data;
    if (scale === 1) break;
  }
  return null;
}
