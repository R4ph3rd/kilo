import { vi } from 'vitest';

/** What the mocked decoder reads in the current frame. */
export const view: { code: string | null } = { code: null };

export interface FakeCamera {
  getUserMedia: ReturnType<typeof vi.fn>;
  stops: ReturnType<typeof vi.fn>;
  torch: ReturnType<typeof vi.fn>;
}

/** A camera in jsdom. `failure` is the DOMException name getUserMedia rejects with. */
export function fakeCamera(options: { failure?: string; torch?: boolean } = {}): FakeCamera {
  const stops = vi.fn();
  const torch = vi.fn(async () => undefined);
  const track = {
    stop: stops,
    addEventListener: vi.fn(),
    getCapabilities: () => ({ torch: options.torch ?? false }),
    applyConstraints: torch,
  };
  const getUserMedia = vi.fn(async () => {
    if (options.failure) throw Object.assign(new Error('camera'), { name: options.failure });
    return { getTracks: () => [track], getVideoTracks: () => [track] };
  });
  Object.defineProperty(navigator, 'mediaDevices', {
    configurable: true,
    value: { getUserMedia },
  });
  Object.defineProperty(HTMLMediaElement.prototype, 'srcObject', {
    configurable: true,
    set: () => undefined,
  });
  return { getUserMedia, stops, torch };
}

export function removeCamera(): void {
  view.code = null;
  Reflect.deleteProperty(navigator, 'mediaDevices');
}
