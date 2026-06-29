import type { PropsWithChildren } from 'react';
import type { RouteId, ShellRoute } from '../routes';
import type { ShellSettings } from '../../lib/settings/settings';
import { AppSidebar } from './AppSidebar';
import { AppHeader } from './AppHeader';
import { AppContent } from './AppContent';

interface AppLayoutProps extends PropsWithChildren {
  routes: ShellRoute[];
  activeRoute: RouteId;
  onRouteChange: (route: RouteId) => void;
  settings: ShellSettings;
}

export function AppLayout(props: AppLayoutProps) {
  return (
    <div className="flex h-screen overflow-hidden bg-background text-foreground">
      <AppSidebar
        routes={props.routes}
        activeRoute={props.activeRoute}
        onRouteChange={props.onRouteChange}
      />
      <main className="flex min-w-0 flex-1 flex-col">
        <AppHeader />
        <AppContent>{props.children}</AppContent>
      </main>
    </div>
  );
}