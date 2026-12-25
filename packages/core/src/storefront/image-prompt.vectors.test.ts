// The core prompt builder reproduces the Python reference byte for byte (K-ANA-012, K-ANA-013).
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { canonicalJson } from '../events/hash.js';
import {
  buildImagePrompt,
  canonicalImageInput,
  imagePromptHash,
  imageSourceHash,
  type ImagePromptInput,
} from './image-prompt.js';

interface Vectors {
  cases: {
    id: string;
    input: ImagePromptInput;
    canonicalJson: string;
    prompt: string;
    sourceHash: string;
    promptHash: string;
  }[];
  errors: { id: string; input: ImagePromptInput }[];
}

const vectors = JSON.parse(
  readFileSync(
    new URL('../../../../analytics/fixtures/image_prompts.json', import.meta.url),
    'utf8',
  ),
) as Vectors;

describe('image prompt golden vectors', () => {
  it('has the expected coverage', () => {
    expect(vectors.cases.length).toBeGreaterThanOrEqual(24);
    expect(vectors.errors.length).toBeGreaterThan(0);
  });

  it.each(vectors.cases)('reproduces $id', async (c) => {
    expect(canonicalJson(canonicalImageInput(c.input))).toBe(c.canonicalJson);
    const prompt = buildImagePrompt(c.input);
    expect(prompt).toBe(c.prompt);
    expect(await imageSourceHash(c.input)).toBe(c.sourceHash);
    expect(await imagePromptHash(prompt)).toBe(c.promptHash);
  });

  it.each(vectors.errors)('refuses $id', (c) => {
    expect(() => buildImagePrompt(c.input)).toThrow(TypeError);
  });
});
