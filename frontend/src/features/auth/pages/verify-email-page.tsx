import { useEffect, useRef } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router';
import { CheckCircle2, Loader2, XCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useDocumentTitle } from '@/hooks/use-document-title';
import { getErrorMessage } from '@/lib/errors';
import { queryKeys } from '@/lib/query-keys';
import { authApi } from '../api';

export default function VerifyEmailPage() {
  useDocumentTitle('Verify email');
  const [params] = useSearchParams();
  const token = params.get('token');
  const qc = useQueryClient();
  const mutation = useMutation({
    mutationFn: authApi.verifyEmail,
    meta: { silent: true },
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.me }),
  });
  // Verification is a one-shot side effect triggered by arriving on this URL.
  const started = useRef(false);
  useEffect(() => {
    if (token && !started.current) {
      started.current = true;
      mutation.mutate(token);
    }
  }, [token, mutation]);

  const state = !token
    ? 'error'
    : mutation.isSuccess
      ? 'success'
      : mutation.isError
        ? 'error'
        : 'pending';
  return (
    <div className="space-y-4 text-center" aria-live="polite">
      {state === 'pending' && (
        <>
          <Loader2 className="mx-auto size-10 animate-spin text-primary" />
          <h1 className="text-xl font-semibold">Verifying your email…</h1>
        </>
      )}
      {state === 'success' && (
        <>
          <CheckCircle2 className="mx-auto size-12 text-success" />
          <h1 className="text-2xl font-semibold tracking-tight">Email verified</h1>
          <p className="text-sm text-muted-foreground">Thanks! Your account is fully activated.</p>
          <Button asChild className="w-full">
            <Link to="/app">Continue to Keystone</Link>
          </Button>
        </>
      )}
      {state === 'error' && (
        <>
          <XCircle className="mx-auto size-12 text-destructive" />
          <h1 className="text-2xl font-semibold tracking-tight">Verification failed</h1>
          <p className="text-sm text-muted-foreground">
            {token ? getErrorMessage(mutation.error) : 'This link is missing its token.'} You can
            request a new link from the banner after signing in.
          </p>
          <Button asChild variant="outline" className="w-full">
            <Link to="/app">Go to app</Link>
          </Button>
        </>
      )}
    </div>
  );
}
