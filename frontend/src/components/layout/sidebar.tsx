import { NavLink } from 'react-router';
import { PanelLeftClose, PanelLeftOpen } from 'lucide-react';
import { Logo } from '@/components/common/logo';
import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { useAuthenticatedMe } from '@/features/auth/hooks';
import { usePermissions } from '@/features/organizations/hooks';
import { cn } from '@/lib/utils';
import { useUiStore } from '@/stores/ui-store';
import { ADMIN_NAV, ORG_NAV, type NavItem } from './nav-items';
import { OrgSwitcher } from './org-switcher';

function NavEntry({
  item,
  collapsed,
  onNavigate,
}: {
  item: NavItem;
  collapsed: boolean;
  onNavigate?: () => void;
}) {
  const link = (
    <NavLink
      to={item.to}
      end={item.end}
      onClick={onNavigate}
      className={({ isActive }) =>
        cn(
          'group flex h-9 items-center gap-3 rounded-md px-2.5 text-sm font-medium text-sidebar-foreground/80 transition-colors hover:bg-sidebar-accent/60 hover:text-sidebar-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
          isActive && 'bg-sidebar-accent text-sidebar-accent-foreground hover:bg-sidebar-accent',
          collapsed && 'justify-center px-0',
        )
      }
    >
      <item.icon className="size-4 shrink-0" aria-hidden />
      {collapsed ? (
        <span className="sr-only">{item.label}</span>
      ) : (
        <span className="truncate">{item.label}</span>
      )}
    </NavLink>
  );
  if (!collapsed) return link;
  return (
    <Tooltip>
      <TooltipTrigger asChild>{link}</TooltipTrigger>
      <TooltipContent side="right">{item.label}</TooltipContent>
    </Tooltip>
  );
}

export function SidebarContent({
  collapsed = false,
  onNavigate,
}: {
  collapsed?: boolean;
  onNavigate?: () => void;
}) {
  const { can } = usePermissions();
  const me = useAuthenticatedMe();
  const items = ORG_NAV.filter((i) => !i.permission || can(i.permission));
  return (
    <div className="flex h-full flex-col gap-4 p-3">
      <div className={cn('flex h-10 items-center px-1', collapsed && 'justify-center px-0')}>
        <Logo collapsed={collapsed} />
      </div>
      <OrgSwitcher collapsed={collapsed} />
      <nav aria-label="Main" className="flex flex-1 flex-col gap-1">
        {items.map((item) => (
          <NavEntry key={item.to} item={item} collapsed={collapsed} onNavigate={onNavigate} />
        ))}
        {me.user.platformRole === 'SUPER_ADMIN' && (
          <>
            <div
              className={cn(
                'mt-4 mb-1 px-2.5 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase',
                collapsed && 'sr-only',
              )}
            >
              Platform
            </div>
            {ADMIN_NAV.map((item) => (
              <NavEntry key={item.to} item={item} collapsed={collapsed} onNavigate={onNavigate} />
            ))}
          </>
        )}
      </nav>
    </div>
  );
}

export function Sidebar() {
  const { sidebarCollapsed, toggleSidebar } = useUiStore();
  return (
    <aside
      className={cn(
        'sticky top-0 hidden h-dvh shrink-0 flex-col border-r border-sidebar-border bg-sidebar transition-[width] duration-200 lg:flex',
        sidebarCollapsed ? 'w-16' : 'w-64',
      )}
      aria-label="Sidebar"
    >
      <div className="min-h-0 flex-1 overflow-y-auto">
        <SidebarContent collapsed={sidebarCollapsed} />
      </div>
      <div
        className={cn(
          'border-t border-sidebar-border p-3',
          sidebarCollapsed && 'flex justify-center',
        )}
      >
        <Button
          variant="ghost"
          size="sm"
          onClick={toggleSidebar}
          aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          className={cn(!sidebarCollapsed && 'w-full justify-start')}
        >
          {sidebarCollapsed ? (
            <PanelLeftOpen />
          ) : (
            <>
              <PanelLeftClose /> Collapse
            </>
          )}
        </Button>
      </div>
    </aside>
  );
}
