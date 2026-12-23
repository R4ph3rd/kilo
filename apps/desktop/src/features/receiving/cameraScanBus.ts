// Camera scans of the phone shell (K-PLT-128) reach the open delivery through this bus, so the
// receiving flow is reused as is: a camera code is handled exactly like a HID scanner burst.
type Listener = (raw: string) => void;
const listeners = new Set<Listener>();

/** Subscribes the open delivery's scan handler. Returns the unsubscribe function. */
export function onCameraScan(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Delivers a code to the open delivery. False when no delivery is open to take it. */
export function publishCameraScan(raw: string): boolean {
  if (listeners.size === 0) return false;
  for (const l of [...listeners]) l(raw);
  return true;
}
