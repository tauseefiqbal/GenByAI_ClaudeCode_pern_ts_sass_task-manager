import {
  BarChart3,
  Building2,
  CreditCard,
  FolderKanban,
  LayoutDashboard,
  ScrollText,
  Settings,
  Shield,
  Users,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { Permission } from '@keystone/shared';

export interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  permission?: Permission;
  end?: boolean;
}

export const ORG_NAV: NavItem[] = [
  {
    to: '/app',
    label: 'Dashboard',
    icon: LayoutDashboard,
    permission: 'organization:read',
    end: true,
  },
  { to: '/app/projects', label: 'Projects', icon: FolderKanban, permission: 'projects:read' },
  { to: '/app/members', label: 'Members', icon: Users, permission: 'members:read' },
  { to: '/app/billing', label: 'Billing', icon: CreditCard, permission: 'billing:read' },
  { to: '/app/audit-log', label: 'Audit log', icon: ScrollText, permission: 'audit:read' },
  { to: '/app/settings', label: 'Settings', icon: Settings, permission: 'organization:read' },
];

export const ADMIN_NAV: NavItem[] = [{ to: '/app/admin', label: 'Platform admin', icon: Shield }];

export const ICONS = { Building2, BarChart3 };
