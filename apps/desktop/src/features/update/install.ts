import { invoke } from '@tauri-apps/api/core';
import type { Update } from './release';

/** The installer is for Windows, and only the desktop app can run it. */
export function updatesSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    '__TAURI_INTERNALS__' in window &&
    /Windows/.test(window.navigator.userAgent)
  );
}

/**
 * Tauri command `install_update`: downloads the installer, checks its SHA-256, starts it
 * silently and quits the app. It only returns by failing, with a French message.
 */
export async function installUpdate({ url, sha256 }: Update): Promise<void> {
  await invoke('install_update', { url, sha256 });
}
