import { Router } from 'express';
import { requirePermission, requireVerifiedEmail } from '@/middlewares/authorize';
import { loadTenant } from '@/middlewares/tenant';
import { validate } from '@/middlewares/validate';
import { emailLimiter } from '@/middlewares/rateLimiters';
import { requireFeature } from '@/modules/billing/entitlement.service';
import { organizationController } from '@/modules/organizations/organization.controller';
import {
  createOrganizationSchema,
  deleteOrganizationSchema,
  orgIdParams,
  transferOwnershipSchema,
  updateOrganizationSchema,
} from '@/modules/organizations/organization.schemas';
import { memberController } from '@/modules/members/member.controller';
import {
  listMembersQuery,
  memberParams,
  updateMemberSchema,
} from '@/modules/members/member.schemas';
import { invitationController } from '@/modules/invitations/invitation.controller';
import {
  createInvitationSchema,
  listInvitationsQuery,
  orgInvitationParams,
} from '@/modules/invitations/invitation.schemas';
import { projectController } from '@/modules/projects/project.controller';
import {
  createProjectSchema,
  listProjectsQuery,
  projectParams,
  updateProjectSchema,
} from '@/modules/projects/project.schemas';
import { billingController } from '@/modules/billing/billing.controller';
import { paymentsQuery, planChangeSchema, trialSchema } from '@/modules/billing/billing.schemas';
import { auditController, listAuditQuery } from '@/modules/audit/audit.controller';

/** Organization collection + every tenant-scoped resource under /organizations/:orgId. */
export const organizationRouter = Router();

organizationRouter.get('/', organizationController.listMine);
organizationRouter.post(
  '/',
  validate({ body: createOrganizationSchema }),
  organizationController.create,
);

// Everything below requires membership in :orgId (tenant isolation boundary).
const tenant = Router({ mergeParams: true });
organizationRouter.use('/:orgId', validate({ params: orgIdParams }), loadTenant, tenant);

tenant.get('/', organizationController.current);
tenant.patch(
  '/',
  requirePermission('organization:update'),
  validate({ body: updateOrganizationSchema }),
  organizationController.update,
);
tenant.delete(
  '/',
  requirePermission('organization:delete'),
  validate({ body: deleteOrganizationSchema }),
  organizationController.remove,
);
tenant.post(
  '/transfer-ownership',
  requirePermission('organization:transfer'),
  validate({ body: transferOwnershipSchema }),
  organizationController.transfer,
);
tenant.post('/leave', organizationController.leave);
tenant.get('/dashboard', requirePermission('organization:read'), organizationController.dashboard);

// Members
tenant.get(
  '/members',
  requirePermission('members:read'),
  validate({ query: listMembersQuery }),
  memberController.list,
);
tenant.patch(
  '/members/:memberId',
  requirePermission('members:update'),
  validate({ params: memberParams, body: updateMemberSchema }),
  memberController.update,
);
tenant.delete(
  '/members/:memberId',
  requirePermission('members:remove'),
  validate({ params: memberParams }),
  memberController.remove,
);

// Invitations
tenant.get(
  '/invitations',
  requirePermission('members:read'),
  validate({ query: listInvitationsQuery }),
  invitationController.listForOrg,
);
tenant.post(
  '/invitations',
  requirePermission('members:invite'),
  requireVerifiedEmail,
  emailLimiter,
  validate({ body: createInvitationSchema }),
  invitationController.create,
);
tenant.post(
  '/invitations/:invitationId/resend',
  requirePermission('members:invite'),
  requireVerifiedEmail,
  emailLimiter,
  validate({ params: orgInvitationParams }),
  invitationController.resend,
);
tenant.delete(
  '/invitations/:invitationId',
  requirePermission('members:invite'),
  validate({ params: orgInvitationParams }),
  invitationController.revoke,
);

// Projects (example tenant-owned resource)
tenant.get(
  '/projects',
  requirePermission('projects:read'),
  validate({ query: listProjectsQuery }),
  projectController.list,
);
tenant.get(
  '/projects/export',
  requirePermission('projects:export'),
  requireFeature('data_export'),
  validate({ query: listProjectsQuery }),
  projectController.exportCsv,
);
tenant.post(
  '/projects',
  requirePermission('projects:create'),
  validate({ body: createProjectSchema }),
  projectController.create,
);
tenant.get(
  '/projects/:projectId',
  requirePermission('projects:read'),
  validate({ params: projectParams }),
  projectController.get,
);
tenant.patch(
  '/projects/:projectId',
  requirePermission('projects:update'),
  validate({ params: projectParams, body: updateProjectSchema }),
  projectController.update,
);
tenant.delete(
  '/projects/:projectId',
  requirePermission('projects:delete'),
  validate({ params: projectParams }),
  projectController.remove,
);

// Billing
tenant.get(
  '/billing/subscription',
  requirePermission('billing:read'),
  billingController.subscription,
);
tenant.get(
  '/billing/payments',
  requirePermission('billing:read'),
  validate({ query: paymentsQuery }),
  billingController.payments,
);
tenant.post(
  '/billing/trial',
  requirePermission('billing:manage'),
  validate({ body: trialSchema }),
  billingController.startTrial,
);
tenant.post(
  '/billing/checkout',
  // Unverified emails may pay: Stripe collects/confirms the billing email itself, and our
  // payment notification emails are simply not delivered until the address is verified.
  requirePermission('billing:manage'),
  validate({ body: planChangeSchema }),
  billingController.checkout,
);
tenant.post(
  '/billing/change-plan',
  requirePermission('billing:manage'),
  validate({ body: planChangeSchema }),
  billingController.changePlan,
);
tenant.post('/billing/cancel', requirePermission('billing:manage'), billingController.cancel);
tenant.post('/billing/resume', requirePermission('billing:manage'), billingController.resume);
tenant.post('/billing/portal', requirePermission('billing:manage'), billingController.portal);

// Audit log (plan-gated)
tenant.get(
  '/audit-logs',
  requirePermission('audit:read'),
  requireFeature('audit_log'),
  validate({ query: listAuditQuery }),
  auditController.list,
);
