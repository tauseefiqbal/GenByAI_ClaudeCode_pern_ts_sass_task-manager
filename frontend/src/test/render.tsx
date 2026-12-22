import type { ReactElement } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import { createMemoryRouter, RouterProvider, type RouteObject } from 'react-router';
import { TooltipProvider } from '@/components/ui/tooltip';
import type { MeDto } from '@keystone/shared';

export function createTestQueryClient() {
  return new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false } },
  });
}

/** Renders routes inside the same providers the app uses, with an in-memory router. */
export function renderRoutes(
  routes: RouteObject[],
  { initialPath = '/', queryClient = createTestQueryClient() } = {},
) {
  const router = createMemoryRouter(routes, { initialEntries: [initialPath] });
  const utils = render(
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <RouterProvider router={router} />
      </TooltipProvider>
    </QueryClientProvider>,
  );
  return { ...utils, router, queryClient };
}

export function renderWithProviders(
  ui: ReactElement,
  opts: { initialPath?: string; queryClient?: QueryClient } = {},
) {
  return renderRoutes([{ path: '*', element: ui }], opts);
}

export const fakeMe = (
  overrides: Partial<MeDto['user']> = {},
  memberships: MeDto['memberships'] = [],
): MeDto => ({
  user: {
    id: 'u1',
    email: 'olivia@example.com',
    firstName: 'Olivia',
    lastName: 'Chen',
    fullName: 'Olivia Chen',
    avatarUrl: null,
    jobTitle: null,
    platformRole: 'USER',
    status: 'ACTIVE',
    emailVerified: true,
    lastLoginAt: null,
    createdAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  },
  preferences: {
    theme: 'SYSTEM',
    locale: 'en',
    timezone: 'UTC',
    emailNotifications: true,
    productUpdates: false,
    defaultOrganizationId: null,
  },
  memberships,
});
