import { describe, it, expect, vi, beforeEach } from 'vitest';
import { uploadImage } from '../services/media.js';
import { Media } from '../models/index.js';
import { v2 as cloudinary } from 'cloudinary';

vi.mock('cloudinary', () => ({ v2: { config: vi.fn(), uploader: { upload: vi.fn() } } }));
const config = { cloudName: 'test', cloudKey: 'test', cloudSecret: 'test' };
const file = { buffer: Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]) };
beforeEach(() => vi.restoreAllMocks());

describe('image storage', () => {
  it('returns a clear error when storage fails', async () => {
    vi.mocked(cloudinary.uploader.upload).mockRejectedValueOnce(new Error('private provider details'));
    await expect(uploadImage(file, config)).rejects.toMatchObject({ status: 502, message: 'Image storage is temporarily unavailable. Please try again.' });
  });
  it('stores a validated image using the existing Cloudinary limits', async () => {
    vi.mocked(cloudinary.uploader.upload).mockResolvedValueOnce({ public_id: 'sgkpp/test', secure_url: 'https://example.com/test.webp' });
    vi.spyOn(Media, 'create').mockResolvedValueOnce({ publicId: 'sgkpp/test', url: 'https://example.com/test.webp' });
    await expect(uploadImage(file, config)).resolves.toEqual({ publicId: 'sgkpp/test', url: 'https://example.com/test.webp' });
    expect(cloudinary.uploader.upload).toHaveBeenCalledWith(expect.stringMatching(/^data:image\/jpeg;base64,/),
      expect.objectContaining({ format: 'webp', transformation: [{ width: 1600, height: 1600, crop: 'limit', quality: 'auto' }] }));
  });
  it('rejects unsupported content before contacting storage', async () => {
    await expect(uploadImage({ buffer: Buffer.from('not an image') }, config)).rejects.toMatchObject({ status: 400 });
  });
});
