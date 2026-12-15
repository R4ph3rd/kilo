import type { ScaleReader, ScaleReading } from '@kilo/core';
import { useEffect, useRef, useState } from 'react';

/** Latest reading of the scale, exactly as delivered (invariant 4). The ref always holds the newest. */
export function useScale(scale: ScaleReader): {
  reading: ScaleReading | null;
  latest: { current: ScaleReading | null };
} {
  const [reading, setReading] = useState<ScaleReading | null>(null);
  const latest = useRef<ScaleReading | null>(null);
  useEffect(
    () =>
      scale.subscribe((r) => {
        latest.current = r;
        setReading(r);
      }),
    [scale],
  );
  return { reading, latest };
}
