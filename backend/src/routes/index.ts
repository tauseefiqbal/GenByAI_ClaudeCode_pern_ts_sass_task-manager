import { Router } from 'express';
import { authenticate } from '@/middlewares/authenticate';
import { requireSuperAdmin } from '@/middlewares/authorize';
import { validate } from '@/middlewares/validate';
import { authRouter } from '@/modules/auth/auth.routes';
import { healthController } from '@/modules/health/health.controller';
import { billingController } from '@/modules/billing/billing.controller';
import { userController } from '@/modules/users/user.controller';
import {
  deactivateSchema,
  updatePreferencesSchema,
  updateProfileSchema,
} from '@/modules/users/user.schemas';
import { invitationController } from '@/modules/invitations/invitation.controller';
import {
  invitationIdParams,
  invitationTokenBody,
  invitationTokenParams,
} from '@/modules/invitations/invitation.schemas';
import {
  notificationController,
  listNotificationsQuery,
  notificationIdParams,
} from '@/modules/notifications/notification.controller';
import { roleService } from '@/modules/roles/role.service';
import {
  adminController,
  adminOrgsQuery,
  adminUsersQuery,
  roleIdParams,
  rolePermissionsSchema,
  userIdParams,
  userStatusSchema,
} from '@/modules/admin/admin.controller';
import { sendSuccess } from '@/utils/response';
import { organizationRouter } from './organization.routes';

export const apiRouter = Router();

// Public
apiRouter.get('/health', healthController.live);
apiRouter.get('/health/ready', healthController.ready);
apiRouter.get('/plans', billingController.plans);
apiRouter.use('/auth', authRouter);
apiRouter.get(
  '/invitations/token/:token',
  validate({ params: invitationTokenParams }),
  invitationController.preview,
);

// Authenticated
apiRouter.use(authenticate);

apiRouter.patch('/users/me', validate({ body: updateProfileSchema }), userController.updateProfile);
apiRouter.get('/users/me/preferences', userController.getPreferences);
apiRouter.patch(
  '/users/me/preferences',
  validate({ body: updatePreferencesSchema }),
  userController.updatePreferences,
);
apiRouter.post(
  '/users/me/deactivate',
  validate({ body: deactivateSchema }),
  userController.deactivate,
);

apiRouter.get('/invitations', invitationController.listMine);
apiRouter.post(
  '/invitations/accept',
  validate({ body: invitationTokenBody }),
  invitationController.acceptByToken,
);
apiRouter.post(
  '/invitations/:invitationId/accept',
  validate({ params: invitationIdParams }),
  invitationController.accept,
);
apiRouter.post(
  '/invitations/:invitationId/reject',
  validate({ params: invitationIdParams }),
  invitationController.reject,
);

apiRouter.get(
  '/notifications',
  validate({ query: listNotificationsQuery }),
  notificationController.list,
);
apiRouter.get('/notifications/unread-count', notificationController.unreadCount);
apiRouter.post('/notifications/read-all', notificationController.markAllRead);
apiRouter.post(
  '/notifications/:notificationId/read',
  validate({ params: notificationIdParams }),
  notificationController.markRead,
);
apiRouter.delete(
  '/notifications/:notificationId',
  validate({ params: notificationIdParams }),
  notificationController.remove,
);

apiRouter.get('/roles', async (_req, res) => sendSuccess(res, await roleService.list(), 'Roles'));
apiRouter.get('/permissions', async (_req, res) =>
  sendSuccess(res, await roleService.listPermissions(), 'Permissions'),
);

apiRouter.use('/organizations', organizationRouter);

// Platform administration (SUPER_ADMIN)
const admin = Router();
admin.use(requireSuperAdmin);
admin.get('/stats', adminController.stats);
admin.get('/users', validate({ query: adminUsersQuery }), adminController.users);
admin.patch(
  '/users/:userId/status',
  validate({ params: userIdParams, body: userStatusSchema }),
  adminController.setUserStatus,
);
admin.get('/organizations', validate({ query: adminOrgsQuery }), adminController.organizations);
admin.put(
  '/roles/:roleId/permissions',
  validate({ params: roleIdParams, body: rolePermissionsSchema }),
  adminController.setRolePermissions,
);
apiRouter.use('/admin', admin);
