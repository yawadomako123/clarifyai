// Image intake shared by Clarify and Translator: re-encode, QR scan, cloud consent.
import { toast } from "../notify.js";
import { icon } from "./icons.js";

/** Returns { url, base64, mimeType, qr } or null if the file can't be opened. */
export async function loadImage(file) {
  let bmp;
  try {
    bmp = await createImageBitmap(file);
  } catch {
    toast("That image format can't be opened here. Try a JPEG, PNG or a screenshot.", { type: "error" });
    return null;
  }
  let qr = null;
  try {
    const { decodeQR } = await import("../qr.js"); // loaded only when an image is used
    qr = decodeQR(bmp);
  } catch (e) { console.warn("QR scan failed", e); }
  return { ...toJpeg(bmp), qr };
}

/** Re-encode to JPEG (strips EXIF/GPS metadata) and cap the size for the on-device token budget. */
function toJpeg(bmp, max = 1280) {
  const scale = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas");
  c.width = Math.round(bmp.width * scale);
  c.height = Math.round(bmp.height * scale);
  c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
  const url = c.toDataURL("image/jpeg", 0.88);
  return { url, base64: url.split(",")[1], mimeType: "image/jpeg" };
}

/** Ask before an image goes to the cloud. Resolves true/false. */
export function askCloudConsent() {
  let d = document.getElementById("consent");
  if (!d) {
    d = document.createElement("dialog");
    d.id = "consent";
    d.innerHTML = `<form method="dialog">
      <h3>Read this image in the cloud?</h3>
      <p>On-device AI can't read images in this browser. You can send the image to Gemini in the cloud to read its text, or skip and type it yourself.</p>
      <p>The image was already re-encoded on your device, which removed its location and camera metadata.</p>
      <menu>
        <button value="no" class="btn btn-outline">Skip</button>
        <button value="yes" class="btn btn-primary">${icon("cloud")} Send image</button>
      </menu>
    </form>`;
    document.body.append(d);
  }
  return new Promise((resolve) => {
    d.addEventListener("close", () => resolve(d.returnValue === "yes"), { once: true });
    d.returnValue = "";
    d.showModal();
  });
}
