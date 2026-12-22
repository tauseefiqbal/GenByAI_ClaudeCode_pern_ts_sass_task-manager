import { useQuery } from '@tanstack/react-query';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { Building2, Loader2, XCircle } from 'lucide-react';
import { ROLE_LABELS } from '@keystone/shared';
import { Logo } from '@/components/common/logo';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { useMe } from '@/features/auth/hooks';
import { useDocumentTitle } from '@/hooks/use-document-title';
import { getErrorMessage } from '@/lib/errors';
import { queryKeys } from '@/lib/query-keys';
import { formatDate } from '@/lib/utils';
import { invitationsApi } from './api';
import { useAcceptInvitationByToken } from './hooks';

/** Public landing page for emailed invitation links; works for signed-in and anonymous visitors. */
export default function AcceptInvitationPage() {
  useDocumentTitle('Invitation');
  const [params] = useSearchParams();
  const token = params.get('token') ?? '';
  const navigate = useNavigate();
  const { data: me } = useMe();
  const preview = useQuery({
    queryKey: queryKeys.invitationPreview(token),
    queryFn: () => invitationsApi.preview(token),
    enabled: Boolean(token),
  });
  const accept = useAcceptInvitationByToken();
  const inv = preview.data;
  const here = `/invitations/accept?token=${encodeURIComponent(token)}`;
  const emailMatches = me && inv && me.user.email === inv.email;

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-muted/30 px-4 py-12">
      <Logo className="mb-8" />
      <Card className="w-full max-w-md">
        {!token || preview.isError ? (
          <CardHeader className="text-center">
            <XCircle className="mx-auto mb-2 size-10 text-destructive" />
            <CardTitle>Invitation not found</CardTitle>
            <CardDescription>
              {token ? getErrorMessage(preview.error) : 'This link is missing its token.'} Ask the
              person who invited you to send a new invitation.
            </CardDescription>
          </CardHeader>
        ) : preview.isPending ? (
          <CardContent className="flex justify-center py-10">
            <Loader2 className="size-8 animate-spin text-primary" aria-label="Loading invitation" />
          </CardContent>
        ) : (
          <>
            <CardHeader className="text-center">
              <div className="mx-auto mb-2 flex size-12 items-center justify-center rounded-xl bg-accent text-accent-foreground">
                <Building2 />
              </div>
              <CardTitle className="text-xl">Join {inv!.organization.name}</CardTitle>
              <CardDescription>
                {inv!.invitedBy ? `${inv!.invitedBy.fullName} invited you` : 'You were invited'} to
                join as <strong>{ROLE_LABELS[inv!.role]}</strong>.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <div className="rounded-lg border bg-muted/40 p-3">
                <div className="text-muted-foreground">Invitation for</div>
                <div className="font-medium">{inv!.email}</div>
                <div className="mt-1 text-xs text-muted-foreground">
                  {inv!.status === 'PENDING'
                    ? `Expires ${formatDate(inv!.expiresAt)}`
                    : `This invitation is ${inv!.status.toLowerCase()}.`}
                </div>
              </div>
              {me && !emailMatches && (
                <p role="alert" className="rounded-lg border border-warning/40 bg-warning/10 p-3">
                  You're signed in as <strong>{me.user.email}</strong>. Sign in with{' '}
                  <strong>{inv!.email}</strong> to accept.
                </p>
              )}
              {accept.error && (
                <p role="alert" className="text-destructive">
                  {getErrorMessage(accept.error)}
                </p>
              )}
            </CardContent>
            <CardFooter className="flex flex-col gap-2">
              {inv!.status !== 'PENDING' ? (
                <Button asChild className="w-full">
                  <Link to="/app">Go to Keystone</Link>
                </Button>
              ) : !me ? (
                <>
                  <Button asChild className="w-full">
                    <Link
                      to={`/register?invitation=${encodeURIComponent(token)}&email=${encodeURIComponent(inv!.email)}`}
                    >
                      Create account & join
                    </Link>
                  </Button>
                  <Button asChild variant="outline" className="w-full">
                    <Link to={`/login?next=${encodeURIComponent(here)}`}>
                      I already have an account
                    </Link>
                  </Button>
                </>
              ) : emailMatches ? (
                <Button
                  className="w-full"
                  loading={accept.isPending}
                  onClick={() =>
                    accept.mutate(token, { onSuccess: () => navigate('/app', { replace: true }) })
                  }
                >
                  Accept invitation
                </Button>
              ) : (
                <Button asChild variant="outline" className="w-full">
                  <Link to="/app">Back to Keystone</Link>
                </Button>
              )}
            </CardFooter>
          </>
        )}
      </Card>
    </div>
  );
}
