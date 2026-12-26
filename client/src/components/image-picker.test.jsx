import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ImagePicker } from './Common';
import { MAX_PHOTO_BYTES } from '../services/image';

const mocks = vi.hoisted(() => ({ upload: vi.fn() }));
vi.mock('../services/api', async importOriginal => ({ ...await importOriginal(), upload: mocks.upload }));
const photo = (name, size) => new File([new Uint8Array(size)], name, { type: 'image/jpeg' });
beforeEach(() => mocks.upload.mockReset());

describe('admin image picker', () => {
  it('accepts multiple large photos and keeps successful uploads if another fails', async () => {
    const onChange = vi.fn();
    mocks.upload.mockResolvedValueOnce({ publicId: 'one', url: 'https://example.com/one' })
      .mockRejectedValueOnce(new Error('Image storage is temporarily unavailable.'))
      .mockResolvedValueOnce({ publicId: 'three', url: 'https://example.com/three' });
    const { container } = render(<ImagePicker max={5} onChange={onChange}/>);
    const input = container.querySelectorAll('input[type=file]')[1];
    await userEvent.setup().upload(input, [photo('phone1.jpg', 8 * 1024 * 1024), photo('phone2.jpg', 7 * 1024 * 1024), photo('phone3.jpg', 6 * 1024 * 1024)]);
    await waitFor(() => expect(onChange).toHaveBeenCalledWith([
      { publicId: 'one', url: 'https://example.com/one' }, { publicId: 'three', url: 'https://example.com/three' }
    ]));
    expect(screen.getByRole('alert')).toHaveTextContent('phone2.jpg: Image storage is temporarily unavailable.');
    expect(mocks.upload).toHaveBeenCalledTimes(3);
  });
  it('explains the size limit before sending an oversized photo', async () => {
    const { container } = render(<ImagePicker onChange={vi.fn()}/>);
    await userEvent.setup().upload(container.querySelectorAll('input[type=file]')[0], photo('large.jpg', MAX_PHOTO_BYTES + 1));
    expect(await screen.findByRole('alert')).toHaveTextContent('10 MB or less');
    expect(mocks.upload).not.toHaveBeenCalled();
  });
  it('offers a rear-camera input and appends each camera photo to existing images', async () => {
    const onChange = vi.fn(), existing = { publicId: 'existing', url: 'https://example.com/existing' };
    mocks.upload.mockResolvedValue({ publicId: 'camera', url: 'https://example.com/camera' });
    const { container } = render(<ImagePicker max={5} value={[existing]} onChange={onChange}/>);
    const inputs = container.querySelectorAll('input[type=file]');
    expect(inputs[0]).toHaveAttribute('capture', 'environment');
    expect(inputs[0]).not.toHaveAttribute('multiple');
    expect(inputs[1]).toHaveAttribute('multiple');
    await userEvent.setup().upload(inputs[0], photo('camera.jpg', 1024));
    await waitFor(() => expect(onChange).toHaveBeenCalledWith([existing, { publicId: 'camera', url: 'https://example.com/camera' }]));
  });
});
