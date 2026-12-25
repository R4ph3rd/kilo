import type { AiImageJob, AiImageTarget, AiImagesStatus } from '@kilo/core';

export type ImageStatus = 'personal' | 'pending' | 'error' | 'stale' | 'generated' | 'none';

export const jobOf = (
  status: AiImagesStatus | undefined,
  target: AiImageTarget,
  id: string,
): AiImageJob | undefined => status?.jobs.find((j) => j.target === target && j.id === id);

/** What the « Image » column says. A personal photo always wins (decision 4). */
export function imageStatusOf(v: {
  personal: boolean;
  generated: boolean;
  stale: boolean;
  job: AiImageJob | undefined;
}): ImageStatus {
  if (v.personal) return 'personal';
  if (v.job?.state === 'queued' || v.job?.state === 'running') return 'pending';
  if (v.job?.state === 'failed') return 'error';
  if (v.generated) return v.stale ? 'stale' : 'generated';
  return 'none';
}
