import { lazy } from 'react';
import { createBrowserRouter, Navigate, type RouteObject } from 'react-router';
import { AppLayout } from '@/layouts/app-layout';
import { AuthLayout } from '@/layouts/auth-layout';
import {
  RequireAuth,
  RequireGuest,
  RequireOrg,
  RequirePermission,
  RequireSuperAdmin,
} from './guards';

// Route-level code splitting: every page is its own chunk.
const LoginPage = lazy(() => import('@/features/auth/pages/login-page'));
const RegisterPage = lazy(() => import('@/features/auth/pages/register-page'));
const ForgotPasswordPage = lazy(() => import('@/features/auth/pages/forgot-password-page'));
const ResetPasswordPage = lazy(() => import('@/features/auth/pages/reset-password-page'));
const VerifyEmailPage = lazy(() => import('@/features/auth/pages/verify-email-page'));
const AcceptInvitationPage = lazy(() => import('@/features/invitations/accept-invitation-page'));
const OnboardingPage = lazy(() => import('@/features/organizations/onboarding-page'));
const DashboardPage = lazy(() => import('@/features/dashboard/dashboard-page'));
const ProjectsPage = lazy(() => import('@/features/projects/projects-page'));
const MembersPage = lazy(() => import('@/features/members/members-page'));
const BillingPage = lazy(() => import('@/features/billing/billing-page'));
const AuditLogPage = lazy(() => import('@/features/audit/audit-log-page'));
const OrganizationSettingsPage = lazy(
  () => import('@/features/organizations/organization-settings-page'),
);
const NotificationsPage = lazy(() => import('@/features/notifications/notifications-page'));
const MyInvitationsPage = lazy(() => import('@/features/invitations/my-invitations-page'));
const AccountLayout = lazy(() => import('@/features/account/account-layout'));
const ProfilePage = lazy(() => import('@/features/account/profile-page'));
const SecurityPage = lazy(() => import('@/features/account/security-page'));
const PreferencesPage = lazy(() => import('@/features/account/preferences-page'));
const AdminPage = lazy(() => import('@/features/admin/admin-page'));
const NotFoundPage = lazy(() => import('@/pages/not-found-page'));

export const routes: RouteObject[] = [
  { path: '/', element: <Navigate to="/app" replace /> },
  {
    element: <RequireGuest />,
    children: [
      {
        element: <AuthLayout />,
        children: [
          { path: '/login', element: <LoginPage /> },
          { path: '/register', element: <RegisterPage /> },
          { path: '/forgot-password', element: <ForgotPasswordPage /> },
        ],
      },
    ],
  },
  {
    element: <AuthLayout />,
    children: [
      { path: '/reset-password', element: <ResetPasswordPage /> },
      { path: '/verify-email', element: <VerifyEmailPage /> },
    ],
  },
  { path: '/invitations/accept', element: <AcceptInvitationPage /> },
  {
    element: <RequireAuth />,
    children: [
      { path: '/onboarding', element: <OnboardingPage /> },
      {
        path: '/app',
        element: <RequireOrg />,
        children: [
          {
            element: <AppLayout />,
            handle: { crumb: 'Home' },
            children: [
              {
                index: true,
                element: (
                  <RequirePermission permission="organization:read">
                    <DashboardPage />
                  </RequirePermission>
                ),
                handle: { crumb: 'Dashboard' },
              },
              {
                path: 'projects',
                element: (
                  <RequirePermission permission="projects:read">
                    <ProjectsPage />
                  </RequirePermission>
                ),
                handle: { crumb: 'Projects' },
              },
              {
                path: 'members',
                element: (
                  <RequirePermission permission="members:read">
                    <MembersPage />
                  </RequirePermission>
                ),
                handle: { crumb: 'Members' },
              },
              {
                path: 'billing',
                element: (
                  <RequirePermission permission="billing:read">
                    <BillingPage />
                  </RequirePermission>
                ),
                handle: { crumb: 'Billing' },
              },
              {
                path: 'audit-log',
                element: (
                  <RequirePermission permission="audit:read">
                    <AuditLogPage />
                  </RequirePermission>
                ),
                handle: { crumb: 'Audit log' },
              },
              {
                path: 'settings',
                element: (
                  <RequirePermission permission="organization:read">
                    <OrganizationSettingsPage />
                  </RequirePermission>
                ),
                handle: { crumb: 'Settings' },
              },
              {
                path: 'notifications',
                element: <NotificationsPage />,
                handle: { crumb: 'Notifications' },
              },
              {
                path: 'invitations',
                element: <MyInvitationsPage />,
                handle: { crumb: 'Invitations' },
              },
              {
                path: 'account',
                element: <AccountLayout />,
                handle: { crumb: 'Account' },
                children: [
                  { index: true, element: <Navigate to="profile" replace /> },
                  { path: 'profile', element: <ProfilePage />, handle: { crumb: 'Profile' } },
                  { path: 'security', element: <SecurityPage />, handle: { crumb: 'Security' } },
                  {
                    path: 'preferences',
                    element: <PreferencesPage />,
                    handle: { crumb: 'Preferences' },
                  },
                ],
              },
              {
                path: 'admin',
                element: (
                  <RequireSuperAdmin>
                    <AdminPage />
                  </RequireSuperAdmin>
                ),
                handle: { crumb: 'Platform admin' },
              },
              { path: '*', element: <NotFoundPage /> },
            ],
          },
        ],
      },
    ],
  },
  { path: '*', element: <NotFoundPage /> },
];

export const createAppRouter = () => createBrowserRouter(routes);
