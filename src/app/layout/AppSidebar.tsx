import type { RouteId, ShellRoute } from '../routes';
import { APP_BRAND } from '../../lib/brand/brand';

interface AppSidebarProps {
  routes: ShellRoute[];
  activeRoute: RouteId;
  onRouteChange: (route: RouteId) => void;
}

export function AppSidebar(props: AppSidebarProps) {
  return (
    <aside className="flex w-56 shrink-0 flex-col border-r bg-muted/30">
      <div
        className="flex h-12 items-center px-4 text-sm font-semibold"
        data-tauri-drag-region
      >
        {APP_BRAND.displayName}
      </div>

      <nav className="flex flex-1 flex-col gap-1 px-2 py-3">
        {props.routes.map((route) => {
          const active = props.activeRoute === route.id;

          return (
            <button
              key={route.id}
              type="button"
              className={[
                'rounded-md px-3 py-2 text-left text-sm transition',
                active ? 'bg-primary text-primary-foreground' : 'hover:bg-muted',
              ].join(' ')}
              aria-current={active ? 'page' : undefined}
              onClick={() => props.onRouteChange(route.id)}
            >
              {route.label}
            </button>
          );
        })}
      </nav>
    </aside>
  );
}