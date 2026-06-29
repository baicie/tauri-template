import { APP_BRAND } from '../../lib/brand/brand';
import { WindowControls } from '../../components/titlebar/WindowControls';

export function AppHeader() {
  return (
    <header
      className="flex h-12 shrink-0 items-center justify-between border-b px-4"
      data-tauri-drag-region
    >
      <div className="text-sm font-medium">{APP_BRAND.windowTitle}</div>
      <WindowControls />
    </header>
  );
}