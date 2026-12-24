import { v2 as cloudinary } from 'cloudinary';
import { Media } from '../models/index.js';
import { fail } from '../utils/errors.js';

export async function validateMedia(entries = []) {
  for (const entry of entries.filter(Boolean)) {
    if (!await Media.exists({ publicId: entry.publicId, url: entry.url })) fail(400, 'Use an image uploaded through the media library.');
  }
}
export async function uploadImage(file, config) {
  if (!file) fail(400, 'Select an image.');
  const b = file.buffer;
  const jpeg = b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;
  const png = b.length > 8 && b.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10]));
  const webp = b.length > 12 && b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WEBP';
  if (!jpeg && !png && !webp) fail(400, 'Only JPEG, PNG and WebP images are supported.');
  if (!config.cloudName || !config.cloudKey || !config.cloudSecret) fail(503, 'Image storage is not configured.');
  cloudinary.config({ cloud_name: config.cloudName, api_key: config.cloudKey, api_secret: config.cloudSecret, secure: true });
  const mime = jpeg ? 'jpeg' : png ? 'png' : 'webp';
  let result;
  try {
    result = await cloudinary.uploader.upload('data:image/' + mime + ';base64,' + b.toString('base64'), {
      public_id: 'sgkpp/' + crypto.randomUUID(), resource_type: 'image',
      format: 'webp',
      transformation: [{ width: 1600, height: 1600, crop: 'limit', quality: 'auto' }]
    });
  } catch { fail(502, 'Image storage is temporarily unavailable. Please try again.'); }
  const record = await Media.create({ publicId: result.public_id, url: result.secure_url });
  return { publicId: record.publicId, url: record.url };
}
