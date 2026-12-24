export const MAX_PHOTO_BYTES = 10 * 1024 * 1024;
export const MAX_UPLOAD_BYTES = 1_000_000;
const MAX_SIDE = 1600;
const photoTypes = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/avif', 'image/heic', 'image/heif']);

export function validatePhoto(file) {
  if (!file || !file.size) throw new Error('The photo is empty. Choose another file.');
  if (file.size > MAX_PHOTO_BYTES) throw new Error('Choose a photo of 10 MB or less.');
  if (!photoTypes.has(file.type.toLowerCase()) && !(file.type === '' && /\.(jpe?g|png|webp|avif|heic|heif)$/i.test(file.name)))
    throw new Error('Choose a JPEG, PNG, WebP, AVIF, HEIC or HEIF photo.');
}

async function decodePhoto(file) {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
      return { image: bitmap, width: bitmap.width, height: bitmap.height, release: () => bitmap.close() };
    } catch { /* Try the browser's image element decoder. */ }
  }
  const url = URL.createObjectURL(file);
  const image = new Image();
  try {
    await new Promise((resolve, reject) => { image.onload = resolve; image.onerror = reject; image.src = url; });
    return { image, width: image.naturalWidth, height: image.naturalHeight, release: () => URL.revokeObjectURL(url) };
  } catch {
    URL.revokeObjectURL(url);
    throw new Error('This browser could not read the photo. For HEIC photos, export a JPEG and try again.');
  }
}

const encode = (canvas, type, quality) => new Promise((resolve, reject) => {
  canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('Photo compression failed. Try another photo.')), type, quality);
});

// Process one photo at a time to limit memory use on phones. Canvas re-encoding
// also removes camera metadata before the image leaves the device.
export async function preparePhoto(file) {
  validatePhoto(file);
  const decoded = await decodePhoto(file);
  try {
    if (!decoded.width || !decoded.height) throw new Error('The photo has invalid dimensions.');
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Photo resizing is unavailable in this browser.');
    let scale = Math.min(1, MAX_SIDE / Math.max(decoded.width, decoded.height));
    for (let attempt = 0; attempt < 12; attempt++, scale *= 0.8) {
      canvas.width = Math.max(1, Math.round(decoded.width * scale));
      canvas.height = Math.max(1, Math.round(decoded.height * scale));
      context.drawImage(decoded.image, 0, 0, canvas.width, canvas.height);
      for (const quality of [0.86, 0.74, 0.62, 0.5, 0.4]) {
        let blob = await encode(canvas, 'image/webp', quality);
        // Browsers without WebP encoding may silently return PNG. JPEG is a
        // smaller fallback, with a white background for transparent pixels.
        if (blob.type !== 'image/webp') {
          context.globalCompositeOperation = 'destination-over';
          context.fillStyle = '#fff';
          context.fillRect(0, 0, canvas.width, canvas.height);
          context.globalCompositeOperation = 'source-over';
          blob = await encode(canvas, 'image/jpeg', quality);
        }
        if (['image/webp', 'image/jpeg'].includes(blob.type) && blob.size < MAX_UPLOAD_BYTES) {
          const stem = file.name.replace(/\.[^.]+$/, '') || 'photo';
          return new File([blob], `${stem}.${blob.type === 'image/webp' ? 'webp' : 'jpg'}`, { type: blob.type });
        }
      }
    }
    throw new Error('Could not compress this photo below 1 MB. Try another photo.');
  } finally { decoded.release(); }
}
