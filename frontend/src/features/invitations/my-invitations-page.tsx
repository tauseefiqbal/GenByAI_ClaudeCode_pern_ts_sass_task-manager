import { useNavigate } from 'react-router';
import { Building2, Inbox } from 'lucide-react';
import { RoleBadge } from '@/components/common/badges';
import { PageHeader } from '@/components/common/page-header';
import { EmptyState, ErrorState, TableSkeleton } from '@/components/common/states';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { useAuthenticatedMe } from '@/features/auth/hooks';
import { formatDate } from '@/lib/utils';
import { useAcceptInvitation, useMyInvitations, useRejectInvitation } from './hooks';

export default function MyInvitationsPage() {
  const me = useAuthenticatedMe();
  const navigate = useNavigate();
  const { data, isPending, error, refetch } = useMyInvitations();
  const accept = useAcceptInvitation();
  const reject = useRejectInvitation();

  return (
    <>
      <PageHeader
        title="Invitations"
        description={`Pending invitations sent to ${me.user.email}.`}
      />
      {!me.user.emailVerified && (
        <p className="mb-4 rounded-lg border border-warning/40 bg-warning/10 p-3 text-sm">
          Verify your email address before accepting invitations here, or use the link in the
          invitation email.
        </p>
      )}
      {error ? (
        <ErrorState error={error} onRetry={() => void refetch()} />
      ) : isPending ? (
        <Card className="py-0">
          <TableSkeleton rows={2} columns={3} />
        </Card>
      ) : data.length === 0 ? (
        <EmptyState
          icon={Inbox}
          title="No pending invitations"
          description="When someone invites you to their organization, it will show up here."
        />
      ) : (
        <Card className="divide-y py-0">
          {data.map((inv) => (
            <div
              key={inv.id}
              className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="flex items-center gap-3">
                <div className="flex size-10 items-center justify-center rounded-lg bg-accent text-accent-foreground">
                  <Building2 className="size-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2 font-medium">
                    {inv.organization.name} <RoleBadge role={inv.role} />
                  </div>
                  <div className="text-xs text-muted-foreground">
                    {inv.invitedBy ? `From ${inv.invitedBy.fullName} · ` : ''}Expires{' '}
                    {formatDate(inv.expiresAt)}
                  </div>
                </div>
              </div>
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  loading={reject.isPending && reject.variables === inv.id}
                  onClick={() => reject.mutate(inv.id)}
                >
                  Decline
                </Button>
                <Button
                  size="sm"
                  disabled={!me.user.emailVerified}
                  loading={accept.isPending && accept.variables === inv.id}
                  onClick={() => accept.mutate(inv.id, { onSuccess: () => navigate('/app') })}
                >
                  Accept
                </Button>
              </div>
            </div>
          ))}
        </Card>
      )}
    </>
  );
}
