const ALLOWED_IMAGE_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
]);

const MAX_IMAGE_BYTES = 2 * 1024 * 1024; // 2 MB

export function readValidatedImage(file) {
  return new Promise((resolve, reject) => {
    if (!file) {
      reject(new Error("No file selected."));
      return;
    }

    if (!ALLOWED_IMAGE_TYPES.has(file.type)) {
      reject(new Error("Only PNG, JPEG, WEBP, and GIF images are allowed."));
      return;
    }

    if (file.size > MAX_IMAGE_BYTES) {
      reject(new Error("Image must be 2 MB or smaller."));
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === "string" ? reader.result : "";
      if (!/^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(result)) {
        reject(new Error("Invalid image data."));
        return;
      }
      resolve(result);
    };
    reader.onerror = () => reject(new Error("Failed to read image file."));
    reader.readAsDataURL(file);
  });
}
