import { vi } from 'vitest';

/** Fake layout for jsdom: buttons are 100 px wide, placed side by side. Returns a restore function. */
export function fakeLayout(): () => void {
  const left = vi.spyOn(HTMLElement.prototype, 'offsetLeft', 'get').mockImplementation(function (
    this: HTMLElement,
  ) {
    const sibs = Array.from(this.parentElement?.querySelectorAll('button') ?? []);
    return Math.max(0, sibs.indexOf(this as HTMLButtonElement)) * 100;
  });
  const width = vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(100);
  const height = vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(48);
  return () => [left, width, height].forEach((m) => m.mockRestore());
}
