import { createContext, useContext } from 'react';
import type { CheckResult, Update } from './release';

export interface Updates {
  /** Windows desktop app only. */
  supported: boolean;
  /** A newer version, null when none is known or the device is offline. */
  update: Update | null;
  /** « Plus tard » was chosen less than a day ago. */
  snoozed: boolean;
  /** French message of the last failed or refused installation. */
  error: string | null;
  check: () => Promise<CheckResult['status']>;
  snooze: () => void;
  /** Opens the confirmation; nothing runs before it. */
  requestInstall: () => void;
}

export const UpdateContext = createContext<Updates>({
  supported: false,
  update: null,
  snoozed: false,
  error: null,
  check: async () => 'failed',
  snooze: () => {},
  requestInstall: () => {},
});

export const useUpdates = (): Updates => useContext(UpdateContext);
