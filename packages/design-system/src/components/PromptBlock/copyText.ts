/**
 * Copy `text` to the clipboard. `navigator.clipboard` only exists on https and localhost, and the shop
 * is also served over http on the local network, hence the `execCommand` fallback. The temporary
 * field is mounted in `host`, not in `body`, so a focus trap (dialog, drawer) does not steal it back.
 */
export async function copyText(text: string, host: HTMLElement | null): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Permission refused: try the fallback.
  }
  return legacyCopy(text, host ?? document.body);
}

function legacyCopy(text: string, host: HTMLElement): boolean {
  const focused = document.activeElement as HTMLElement | null;
  const area = document.createElement('textarea');
  area.value = text;
  area.readOnly = true;
  area.className = 'kl-sr';
  area.setAttribute('aria-hidden', 'true');
  host.appendChild(area);
  try {
    area.focus();
    area.select();
    return document.execCommand('copy');
  } catch {
    return false;
  } finally {
    area.remove();
    focused?.focus();
  }
}

/** Select the text of an element, so the user can copy it by hand. */
export function selectContents(el: HTMLElement | null): void {
  if (el) window.getSelection()?.selectAllChildren(el);
}
