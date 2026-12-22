import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { AlertCircle } from 'lucide-react';
import { toast } from 'sonner';
import { FormField } from '@/components/forms/form-field';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useDocumentTitle } from '@/hooks/use-document-title';
import { applyServerFieldErrors, getErrorMessage } from '@/lib/errors';
import { useRegister } from '../hooks';
import { registerSchema, type RegisterValues } from '../schemas';

export default function RegisterPage() {
  useDocumentTitle('Create account');
  const [params] = useSearchParams();
  const invitationToken = params.get('invitation') ?? undefined;
  const invitedEmail = params.get('email') ?? '';
  const navigate = useNavigate();
  const register = useRegister();
  const form = useForm<RegisterValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      firstName: '',
      lastName: '',
      email: invitedEmail,
      password: '',
      organizationName: '',
    },
  });

  const onSubmit = form.handleSubmit(async (values) => {
    try {
      await register.mutateAsync({
        ...values,
        organizationName: values.organizationName || undefined,
        invitationToken,
      });
      toast.success(
        invitationToken
          ? 'Welcome aboard! You have joined the organization.'
          : 'Account created. Check your inbox to verify your email.',
      );
      navigate(values.organizationName || invitationToken ? '/app' : '/onboarding', {
        replace: true,
      });
    } catch (error) {
      applyServerFieldErrors(error, form.setError, [
        'firstName',
        'lastName',
        'email',
        'password',
        'organizationName',
      ]);
    }
  });

  const errors = form.formState.errors;
  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <h1 className="text-2xl font-semibold tracking-tight">
          {invitationToken ? 'Accept your invitation' : 'Create your account'}
        </h1>
        <p className="text-sm text-muted-foreground">
          {invitationToken
            ? 'Create an account to join your team.'
            : 'Start free. No credit card required.'}
        </p>
      </div>
      {register.error && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive"
        >
          <AlertCircle className="mt-0.5 size-4 shrink-0" />
          {getErrorMessage(register.error)}
        </div>
      )}
      <form onSubmit={onSubmit} className="grid gap-4" noValidate>
        <div className="grid grid-cols-2 gap-3">
          <FormField label="First name" error={errors.firstName?.message}>
            <Input autoComplete="given-name" autoFocus {...form.register('firstName')} />
          </FormField>
          <FormField label="Last name" error={errors.lastName?.message}>
            <Input autoComplete="family-name" {...form.register('lastName')} />
          </FormField>
        </div>
        <FormField label="Work email" error={errors.email?.message}>
          <Input
            type="email"
            autoComplete="email"
            readOnly={Boolean(invitationToken && invitedEmail)}
            {...form.register('email')}
          />
        </FormField>
        <FormField
          label="Password"
          error={errors.password?.message}
          hint="At least 10 characters with a letter and a number."
        >
          <Input type="password" autoComplete="new-password" {...form.register('password')} />
        </FormField>
        {!invitationToken && (
          <FormField label="Organization name (optional)" error={errors.organizationName?.message}>
            <Input
              placeholder="Acme Inc."
              autoComplete="organization"
              {...form.register('organizationName')}
            />
          </FormField>
        )}
        <Button type="submit" className="w-full" loading={register.isPending}>
          Create account
        </Button>
      </form>
      <p className="text-center text-sm text-muted-foreground">
        Already have an account?{' '}
        <Link
          to={
            invitationToken
              ? `/login?next=${encodeURIComponent(`/invitations/accept?token=${invitationToken}`)}`
              : '/login'
          }
          className="font-medium text-primary hover:underline"
        >
          Sign in
        </Link>
      </p>
    </div>
  );
}
