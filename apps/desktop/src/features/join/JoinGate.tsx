import type { ReactNode } from 'react';
import { JoinScreen } from './JoinScreen';
import { useJoinActive } from './joinSession';

/** Above every first-start screen, on a till and on a phone alike. */
export function JoinGate({ children }: { children: ReactNode }) {
  return useJoinActive() ? <JoinScreen /> : <>{children}</>;
}
