import type { ThemeMode } from '../../lib/settings/settings';

interface ThemeSelectProps {
  value: ThemeMode;
  onChange: (theme: ThemeMode) => void;
}

export function ThemeSelect(props: ThemeSelectProps) {
  return (
    <label className="flex flex-col gap-2 text-sm">
      <span className="font-medium">Theme</span>
      <select
        className="w-48 rounded-md border bg-background px-3 py-2 text-sm"
        value={props.value}
        aria-label="Theme"
        onChange={(event) => props.onChange(event.target.value as ThemeMode)}
      >
        <option value="system">System</option>
        <option value="light">Light</option>
        <option value="dark">Dark</option>
      </select>
    </label>
  );
}