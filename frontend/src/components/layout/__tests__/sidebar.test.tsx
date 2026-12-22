import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { Permission } from '@keystone/shared';
import { renderWithProviders, fakeMe } from '@/test/render';
import { Topbar } from '../topbar';

let permissions: Permission[] = [];
vi.mock('@/features/organizations/hooks', () => ({
  usePermissions: () => ({
    can: (p: Permission) => permissions.includes(p),
    hasFeature: () => false,
    membership: undefined,
  }),
  useActiveOrganization: () => ({
    orgId: 'o1',
    summary: {
      organizationId: 'o1',
      organizationName: 'Acme',
      organizationSlug: 'acme',
      role: 'VIEWER',
      planCode: 'FREE',
    },
    memberships: [],
  }),
  useSwitchOrganization: () => vi.fn(),
  useCreateOrganization: () => ({ mutateAsync: vi.fn(), isPending: false }),
}));
vi.mock('@/features/auth/hooks', () => ({
  useAuthenticatedMe: () => fakeMe(),
  useLogout: () => ({ mutate: vi.fn() }),
}));
vi.mock('@/features/notifications/hooks', () => ({ useUnreadCount: () => ({ data: 3 }) }));

describe('responsive navigation', () => {
  it('opens the mobile drawer and only lists permitted sections', async () => {
    permissions = ['organization:read', 'projects:read', 'members:read'];
    renderWithProviders(<Topbar />);
    expect(screen.getByRole('link', { name: 'Notifications (3 unread)' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Open navigation' }));
    const nav = await screen.findByRole('navigation', { name: 'Main' });
    expect(nav).toHaveTextContent('Projects');
    expect(nav).toHaveTextContent('Members');
    expect(nav).not.toHaveTextContent('Billing');
    expect(nav).not.toHaveTextContent('Audit log');
    expect(nav).not.toHaveTextContent('Platform admin');
  });
});
