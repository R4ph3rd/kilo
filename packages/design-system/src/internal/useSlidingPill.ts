import { useLayoutEffect, useRef, type RefObject } from 'react';

/**
 * Sliding active pill for tab-like controls. The container gets a `kl-slide` class and holds
 * one `<span class="kl-slide__pill" aria-hidden>`; this hook measures the active button
 * (`activeSelector`) and writes its position to CSS variables. The first measure is not
 * animated, later ones slide with a slight bounce (CSS). Re-measures on resize.
 */
export function useSlidingPill(
  ref: RefObject<HTMLElement | null>,
  activeSelector: string,
  deps: unknown[],
): void {
  const first = useRef(true);
  useLayoutEffect(() => {
    const box = ref.current;
    if (!box) return;
    const measure = () => {
      const active = box.querySelector<HTMLElement>(activeSelector);
      // Not laid out (hidden, or no layout engine): keep the plain active background.
      if (!active || active.offsetWidth === 0) {
        box.removeAttribute('data-slide');
        return;
      }
      box.style.setProperty('--kl-pill-x', `${active.offsetLeft}px`);
      box.style.setProperty('--kl-pill-y', `${active.offsetTop}px`);
      box.style.setProperty('--kl-pill-w', `${active.offsetWidth}px`);
      box.style.setProperty('--kl-pill-h', `${active.offsetHeight}px`);
      box.setAttribute('data-slide', first.current ? 'ready' : 'on');
    };
    measure();
    first.current = false;
    // After the first paint the pill may animate.
    const raf = requestAnimationFrame(() => {
      if (box.getAttribute('data-slide')) box.setAttribute('data-slide', 'on');
    });
    const ro = typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(measure);
    ro?.observe(box);
    Array.from(box.children).forEach((c) => ro?.observe(c));
    window.addEventListener('resize', measure);
    return () => {
      cancelAnimationFrame(raf);
      ro?.disconnect();
      window.removeEventListener('resize', measure);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
}
