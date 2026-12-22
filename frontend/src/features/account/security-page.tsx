import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router';
import { Laptop, LogOut } from 'lucide-react';
import { toast } from 'sonner';
import type { z } from 'zod';
import { ConfirmDialog } from '@/components/common/confirm-dialog';
import { ErrorState, TableSkeleton } from '@/components/common/states';
import { FormField } from '@/components/forms/form-field';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { authApi } from '@/features/auth/api';
import { changePasswordSchema } from '@/features/auth/schemas';
import { useDocumentTitle } from '@/hooks/use-document-title';
import { applyServerFieldErrors, getErrorMessage } from '@/lib/errors';
import { queryKeys } from '@/lib/query-keys';
import { formatRelative } from '@/lib/utils';
import { accountApi } from './api';
import { useState } from 'react';

function describeAgent(ua: string | null): string {
  if (!ua) return 'Unknown device';
  const browser = /Edg\//.test(ua)
    ? 'Edge'
    : /Chrome\//.test(ua)
      ? 'Chrome'
      : /Firefox\//.test(ua)
        ? 'Firefox'
        : /Safari\//.test(ua)
          ? 'Safari'
          : 'Browser';
  const os = /Windows/.test(ua)
    ? 'Windows'
    : /Mac OS X/.test(ua)
      ? 'macOS'
      : /Android/.test(ua)
        ? 'Android'
        : /iPhone|iPad/.test(ua)
          ? 'iOS'
          : /Linux/.test(ua)
            ? 'Linux'
            : '';
  return [browser, os && `on ${os}`].filter(Boolean).join(' ');
}

function ChangePasswordCard() {
  const form = useForm<z.infer<typeof changePasswordSchema>>({
    resolver: zodResolver(changePasswordSchema),
    defaultValues: { currentPassword: '', newPassword: '', confirmPassword: '' },
  });
  const qc = useQueryClient();
  const change = useMutation({
    mutationFn: (v: { currentPassword: string; newPassword: string }) =>
      authApi.changePassword(v.currentPassword, v.newPassword),
    meta: { silent: true },
    onSuccess: () => {
      toast.success('Password changed. Other sessions were signed out.');
      form.reset();
      return qc.invalidateQueries({ queryKey: queryKeys.sessions });
    },
  });
  const onSubmit = form.handleSubmit((v) =>
    change.mutateAsync(v).catch((e) => {
      if (!applyServerFieldErrors(e, form.setError, ['currentPassword', 'newPassword']))
        toast.error(getErrorMessage(e));
    }),
  );
  return (
    <Card>
      <CardHeader>
        <CardTitle>Change password</CardTitle>
        <CardDescription>
          Use at least 10 characters including a letter and a number.
        </CardDescription>
      </CardHeader>
      <form onSubmit={onSubmit} noValidate>
        <CardContent className="grid gap-4 sm:max-w-md">
          <FormField
            label="Current password"
            error={form.formState.errors.currentPassword?.message}
          >
            <Input
              type="password"
              autoComplete="current-password"
              {...form.register('currentPassword')}
            />
          </FormField>
          <FormField label="New password" error={form.formState.errors.newPassword?.message}>
            <Input type="password" autoComplete="new-password" {...form.register('newPassword')} />
          </FormField>
          <FormField
            label="Confirm new password"
            error={form.formState.errors.confirmPassword?.message}
          >
            <Input
              type="password"
              autoComplete="new-password"
              {...form.register('confirmPassword')}
            />
          </FormField>
        </CardContent>
        <CardFooter className="mt-5 justify-end border-t pt-5">
          <Button type="submit" loading={change.isPending}>
            Update password
          </Button>
        </CardFooter>
      </form>
    </Card>
  );
}

function SessionsCard() {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const { data, isPending, error, refetch } = useQuery({
    queryKey: queryKeys.sessions,
    queryFn: authApi.sessions,
  });
  const revoke = useMutation({
    mutationFn: authApi.revokeSession,
    onSuccess: ({ current }) => {
      if (current) {
        qc.clear();
        navigate('/login', { replace: true });
        return;
      }
      toast.success('Session signed out');
      return qc.invalidateQueries({ queryKey: queryKeys.sessions });
    },
  });
  const revokeOthers = useMutation({
    mutationFn: authApi.revokeOtherSessions,
    onSuccess: ({ revoked }) => {
      toast.success(`Signed out ${revoked} other session${revoked === 1 ? '' : 's'}`);
      return qc.invalidateQueries({ queryKey: queryKeys.sessions });
    },
  });
  return (
    <Card>
      <CardHeader>
        <CardTitle>Active sessions</CardTitle>
        <CardDescription>Devices currently signed in to your account.</CardDescription>
        <CardAction>
          <Button
            variant="outline"
            size="sm"
            disabled={!data || data.length < 2}
            loading={revokeOthers.isPending}
            onClick={() => revokeOthers.mutate()}
          >
            Sign out others
          </Button>
        </CardAction>
      </CardHeader>
      <CardContent>
        {error ? (
          <ErrorState error={error} onRetry={() => void refetch()} />
        ) : isPending ? (
          <TableSkeleton rows={2} columns={2} />
        ) : (
          <ul className="divide-y rounded-lg border">
            {data.map((s) => (
              <li key={s.id} className="flex items-center gap-3 p-3">
                <Laptop className="size-5 text-muted-foreground" />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 text-sm font-medium">
                    {describeAgent(s.userAgent)}{' '}
                    {s.current && <Badge variant="success">This device</Badge>}
                  </div>
                  <div className="text-xs text-muted-foreground">
                    {s.ipAddress ?? 'Unknown IP'} · Active {formatRelative(s.lastUsedAt)}
                  </div>
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  aria-label="Sign out session"
                  onClick={() => revoke.mutate(s.id)}
                >
                  <LogOut /> Sign out
                </Button>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

function DeactivateCard() {
  const [password, setPassword] = useState('');
  const qc = useQueryClient();
  const navigate = useNavigate();
  const deactivate = useMutation({
    mutationFn: () => accountApi.deactivate(password),
    onSuccess: () => {
      qc.clear();
      qc.setQueryData(queryKeys.me, null);
      navigate('/login', { replace: true });
      toast.success('Your account has been deactivated');
    },
  });
  return (
    <Card className="border-destructive/40">
      <CardHeader>
        <CardTitle className="text-destructive">Deactivate account</CardTitle>
        <CardDescription>
          Signs you out everywhere and blocks sign-in. Transfer ownership of organizations with
          other members first.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <ConfirmDialog
          trigger={<Button variant="destructive">Deactivate my account</Button>}
          title="Deactivate your account?"
          description={
            <span className="grid gap-3">
              <span>
                Enter your password to confirm. An administrator can reactivate the account later.
              </span>
              <Input
                type="password"
                aria-label="Password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </span>
          }
          confirmLabel="Deactivate"
          destructive
          onConfirm={() => deactivate.mutateAsync()}
        />
      </CardContent>
    </Card>
  );
}

export default function SecurityPage() {
  useDocumentTitle('Security');
  return (
    <div className="grid gap-6">
      <ChangePasswordCard />
      <SessionsCard />
      <DeactivateCard />
    </div>
  );
}
