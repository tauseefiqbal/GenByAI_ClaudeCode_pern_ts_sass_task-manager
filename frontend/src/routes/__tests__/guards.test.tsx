import { screen } from '@testing-library/react';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { renderRoutes, fakeMe } from '@/test/render';
import { RequireAuth, RequireGuest, RequireOrg } from '../guards';

vi.mock('@/features/auth/api', () => ({ authApi: { me: vi.fn() } }));
vi.mock('@/features/organizations/api', () => ({ organizationsApi: { membership: vi.fn() } }));
const { authApi } = await import('@/features/auth/api');
const { organizationsApi } = await import('@/features/organizations/api');

const routes = [
  { element: <RequireGuest />, children: [{ path: '/login', element: <div>Login screen</div> }] },
  {
    element: <RequireAuth />,
    children: [
      { path: '/onboarding', element: <div>Onboarding</div> },
      {
        element: <RequireOrg />,
        children: [
          { path: '/app/projects', element: <div>Private projects</div> },
          { path: '/app', element: <div>App home</div> },
        ],
      },
    ],
  },
];

describe('route guards', () => {
  beforeEach(() => vi.clearAllMocks());

  it('redirects anonymous users to login, preserving the destination', async () => {
    vi.mocked(authApi.me).mockResolvedValue(null);
    const { router } = renderRoutes(routes, { initialPath: '/app/projects' });
    expect(await screen.findByText('Login screen')).toBeInTheDocument();
    expect(router.state.location.search).toBe('?next=%2Fapp%2Fprojects');
  });

  it('sends signed-in users without an organization to onboarding', async () => {
    vi.mocked(authApi.me).mockResolvedValue(fakeMe());
    renderRoutes(routes, { initialPath: '/app/projects' });
    expect(await screen.findByText('Onboarding')).toBeInTheDocument();
  });

  it('renders protected content for members', async () => {
    vi.mocked(authApi.me).mockResolvedValue(
      fakeMe({}, [
        {
          organizationId: 'o1',
          organizationName: 'Acme',
          organizationSlug: 'acme',
          role: 'OWNER',
          planCode: 'FREE',
        },
      ]),
    );
    vi.mocked(organizationsApi.membership).mockResolvedValue({
      organization: {
        id: 'o1',
        name: 'Acme',
        slug: 'acme',
        logoUrl: null,
        ownerId: 'u1',
        createdAt: '',
        updatedAt: '',
      },
      role: 'OWNER',
      roleLevel: 100,
      permissions: ['projects:read'],
      features: [],
      planCode: 'FREE',
    });
    renderRoutes(routes, { initialPath: '/app/projects' });
    expect(await screen.findByText('Private projects')).toBeInTheDocument();
  });

  it('keeps signed-in users away from guest pages', async () => {
    vi.mocked(authApi.me).mockResolvedValue(
      fakeMe({}, [
        {
          organizationId: 'o1',
          organizationName: 'Acme',
          organizationSlug: 'acme',
          role: 'OWNER',
          planCode: 'FREE',
        },
      ]),
    );
    vi.mocked(organizationsApi.membership).mockResolvedValue({
      organization: {
        id: 'o1',
        name: 'Acme',
        slug: 'acme',
        logoUrl: null,
        ownerId: 'u1',
        createdAt: '',
        updatedAt: '',
      },
      role: 'OWNER',
      roleLevel: 100,
      permissions: [],
      features: [],
      planCode: 'FREE',
    });
    renderRoutes(routes, { initialPath: '/login' });
    expect(await screen.findByText('App home')).toBeInTheDocument();
  });
});
