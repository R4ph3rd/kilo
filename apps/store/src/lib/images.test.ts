import { describe, expect, it } from 'vitest';
import { personalImageId } from './images';

describe('personalImageId (decision P3)', () => {
  it('keeps a personal photo and drops a generated one', () => {
    expect(personalImageId({ imageId: 'a' })).toBe('a');
    expect(personalImageId({ imageId: 'a', imageGenerated: true })).toBeUndefined();
    expect(personalImageId({})).toBeUndefined();
    expect(personalImageId(undefined)).toBeUndefined();
  });
});
