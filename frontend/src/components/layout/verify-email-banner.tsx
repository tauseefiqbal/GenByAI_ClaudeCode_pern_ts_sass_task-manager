import { MailWarning } from 'lucide-react';
import { toast } from 'sonner';
import { useMutation } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { authApi } from '@/features/auth/api';
import { useAuthenticatedMe } from '@/features/auth/hooks';

export function VerifyEmailBanner() {
  const { user } = useAuthenticatedMe();
  const resend = useMutation({
    mutationFn: authApi.resendVerification,
    onSuccess: () => toast.success('Verification email sent. Check your inbox.'),
  });
  if (user.emailVerified) return null;
  return (
    <div
      role="status"
      className="flex flex-col gap-2 border-b border-warning/30 bg-warning/10 px-4 py-2.5 text-sm sm:flex-row sm:items-center sm:justify-between sm:px-6"
    >
      <span className="flex items-center gap-2">
        <MailWarning
          className="size-4 shrink-0 text-[oklch(0.55_0.13_70)] dark:text-warning"
          aria-hidden
        />
        Verify <strong className="font-medium">{user.email}</strong> to invite teammates and receive
        billing emails.
      </span>
      <Button
        size="sm"
        variant="outline"
        loading={resend.isPending}
        onClick={() => resend.mutate()}
      >
        Resend email
      </Button>
    </div>
  );
}
