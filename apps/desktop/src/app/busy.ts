/**
 * Shared « app busy » flag. A blocking operation (the trial dataset load) holds it for its whole
 * duration; global key consumers such as `useScanner` ignore input while it is held, whatever the
 * order their window listeners were registered in. Counted, so nested holders do not clash.
 */
let holders = 0;

/** Marks the app busy. Returns the release function (idempotent). */
export function holdAppBusy(): () => void {
  holders += 1;
  let released = false;
  return () => {
    if (released) return;
    released = true;
    holders -= 1;
  };
}

export function isAppBusy(): boolean {
  return holders > 0;
}
