import { NavLink, Outlet } from 'react-router';
import { PageHeader } from '@/components/common/page-header';
import { cn } from '@/lib/utils';

const TABS = [
  { to: '/app/account/profile', label: 'Profile' },
  { to: '/app/account/security', label: 'Security' },
  { to: '/app/account/preferences', label: 'Preferences' },
];

export default function AccountLayout() {
  return (
    <>
      <PageHeader
        title="Account"
        description="Manage your personal profile, security and preferences."
      />
      <nav aria-label="Account sections" className="mb-6 flex gap-1 border-b">
        {TABS.map((t) => (
          <NavLink
            key={t.to}
            to={t.to}
            className={({ isActive }) =>
              cn(
                '-mb-px border-b-2 px-3 py-2 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground',
                isActive ? 'border-primary text-foreground' : 'border-transparent',
              )
            }
          >
            {t.label}
          </NavLink>
        ))}
      </nav>
      <Outlet />
    </>
  );
}
