import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/lib/errors';
import { renderRoutes, fakeMe } from '@/test/render';
import LoginPage from '../pages/login-page';

vi.mock('../api', () => ({
  authApi: { login: vi.fn(), me: vi.fn() },
}));
const { authApi } = await import('../api');

describe('LoginPage', () => {
  beforeEach(() => vi.clearAllMocks());

  const setup = (path = '/login') =>
    renderRoutes(
      [
        { path: '/login', element: <LoginPage /> },
        { path: '/app', element: <div>App home</div> },
        { path: '/app/projects', element: <div>Projects area</div> },
      ],
      { initialPath: path },
    );

  it('shows validation errors without calling the API', async () => {
    setup();
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(await screen.findByText('Enter a valid email address')).toBeInTheDocument();
    expect(screen.getByText('Password is required')).toBeInTheDocument();
    expect(authApi.login).not.toHaveBeenCalled();
  });

  it('signs in and redirects to the requested page', async () => {
    vi.mocked(authApi.login).mockResolvedValue({ user: fakeMe().user });
    vi.mocked(authApi.me).mockResolvedValue(fakeMe());
    setup('/login?next=%2Fapp%2Fprojects');
    await userEvent.type(screen.getByLabelText('Email'), 'olivia@example.com');
    await userEvent.type(screen.getByLabelText('Password'), 'Password123!');
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(await screen.findByText('Projects area')).toBeInTheDocument();
    expect(authApi.login).toHaveBeenCalledWith({
      email: 'olivia@example.com',
      password: 'Password123!',
    });
  });

  it('ignores off-site redirect targets', async () => {
    vi.mocked(authApi.login).mockResolvedValue({ user: fakeMe().user });
    vi.mocked(authApi.me).mockResolvedValue(fakeMe());
    setup('/login?next=%2F%2Fevil.example');
    await userEvent.type(screen.getByLabelText('Email'), 'olivia@example.com');
    await userEvent.type(screen.getByLabelText('Password'), 'x');
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(await screen.findByText('App home')).toBeInTheDocument();
  });

  it('displays the server error message', async () => {
    vi.mocked(authApi.login).mockRejectedValue(
      new ApiError('Invalid email or password', 401, 'INVALID_CREDENTIALS'),
    );
    setup();
    await userEvent.type(screen.getByLabelText('Email'), 'olivia@example.com');
    await userEvent.type(screen.getByLabelText('Password'), 'wrong');
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    await waitFor(() =>
      expect(screen.getByRole('alert')).toHaveTextContent('Invalid email or password'),
    );
  });
});
