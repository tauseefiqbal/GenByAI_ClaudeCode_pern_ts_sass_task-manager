import type { OrgRole, ProjectPriority, ProjectStatus, SubscriptionStatus } from '@keystone/shared';
import { ROLE_LABELS } from '@keystone/shared';
import { Badge } from '@/components/ui/badge';
import { PRIORITY_LABEL, PROJECT_STATUS_LABEL } from './labels';

type Variant = 'default' | 'secondary' | 'outline' | 'destructive' | 'success' | 'warning' | 'info';

const ROLE_VARIANT: Record<OrgRole, Variant> = {
  OWNER: 'default',
  ADMIN: 'info',
  MANAGER: 'info',
  MEMBER: 'secondary',
  VIEWER: 'outline',
};
export function RoleBadge({ role }: { role: OrgRole }) {
  return <Badge variant={ROLE_VARIANT[role]}>{ROLE_LABELS[role]}</Badge>;
}

const STATUS_VARIANT: Record<ProjectStatus, Variant> = {
  PLANNING: 'info',
  ACTIVE: 'success',
  ON_HOLD: 'warning',
  COMPLETED: 'secondary',
  ARCHIVED: 'outline',
};
export function ProjectStatusBadge({ status }: { status: ProjectStatus }) {
  return <Badge variant={STATUS_VARIANT[status]}>{PROJECT_STATUS_LABEL[status]}</Badge>;
}

const PRIORITY_DOT: Record<ProjectPriority, string> = {
  LOW: 'bg-muted-foreground/50',
  MEDIUM: 'bg-chart-5',
  HIGH: 'bg-warning',
  URGENT: 'bg-destructive',
};
export function PriorityLabel({ priority }: { priority: ProjectPriority }) {
  return (
    <span className="inline-flex items-center gap-2 text-sm">
      <span className={`size-2 rounded-full ${PRIORITY_DOT[priority]}`} aria-hidden />
      {PRIORITY_LABEL[priority]}
    </span>
  );
}

const SUB_VARIANT: Record<SubscriptionStatus, Variant> = {
  ACTIVE: 'success',
  TRIALING: 'info',
  PAST_DUE: 'warning',
  CANCELED: 'outline',
  INCOMPLETE: 'warning',
  UNPAID: 'destructive',
};
export function SubscriptionStatusBadge({ status }: { status: SubscriptionStatus }) {
  return (
    <Badge variant={SUB_VARIANT[status]}>
      {status === 'PAST_DUE' ? 'Past due' : status.charAt(0) + status.slice(1).toLowerCase()}
    </Badge>
  );
}
