import { Link } from 'react-router';
import { Building2, Inbox, LogOut } from 'lucide-react';
import { Logo } from '@/components/common/logo';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useDocumentTitle } from '@/hooks/use-document-title';
import { useAuthenticatedMe, useLogout } from '@/features/auth/hooks';
import { useMyInvitations } from '@/features/invitations/hooks';
import { Navigate } from 'react-router';
import { CreateOrganizationForm } from './create-organization-dialog';

export default function OnboardingPage() {
  useDocumentTitle('Get started');
  const me = useAuthenticatedMe();
  const logout = useLogout();
  const invitations = useMyInvitations();
  if (me.memberships.length > 0) return <Navigate to="/app" replace />;

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-muted/30 px-4 py-12">
      <Logo className="mb-8" />
      <div className="grid w-full max-w-3xl gap-6 md:grid-cols-[1.2fr_1fr]">
        <Card>
          <CardHeader>
            <div className="mb-2 flex size-10 items-center justify-center rounded-lg bg-accent text-accent-foreground">
              <Building2 className="size-5" />
            </div>
            <CardTitle className="text-xl">Welcome, {me.user.firstName}!</CardTitle>
            <CardDescription>
              Create your first organization to start collaborating. You can invite teammates next.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <CreateOrganizationForm submitLabel="Create organization & continue" />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <div className="mb-2 flex size-10 items-center justify-center rounded-lg bg-accent text-accent-foreground">
              <Inbox className="size-5" />
            </div>
            <CardTitle>Joining a team?</CardTitle>
            <CardDescription>
              {invitations.data?.length
                ? `You have ${invitations.data.length} pending invitation${invitations.data.length > 1 ? 's' : ''}.`
                : 'Ask your admin to invite ' + me.user.email + '. Invitations appear here.'}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button variant="outline" className="w-full" asChild>
              <Link to="/app/invitations">View invitations</Link>
            </Button>
          </CardContent>
        </Card>
      </div>
      <Button variant="ghost" size="sm" className="mt-8" onClick={() => logout.mutate()}>
        <LogOut /> Sign out
      </Button>
    </div>
  );
}
