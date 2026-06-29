import { getCurrentWindow } from '@tauri-apps/api/window';

async function safeRun(action: () => Promise<void>): Promise<void> {
  try {
    await action();
  } catch {
    // Browser test environment or non-Tauri runtime.
  }
}

export function minimizeWindow(): Promise<void> {
  return safeRun(() => getCurrentWindow().minimize());
}

export function toggleMaximizeWindow(): Promise<void> {
  return safeRun(() => getCurrentWindow().toggleMaximize());
}

export function closeWindow(): Promise<void> {
  return safeRun(() => getCurrentWindow().close());
}