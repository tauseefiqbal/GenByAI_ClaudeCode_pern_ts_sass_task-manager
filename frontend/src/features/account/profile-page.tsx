import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';
import { toast } from 'sonner';
import { FormField } from '@/components/forms/form-field';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { useAuthenticatedMe } from '@/features/auth/hooks';
import { applyServerFieldErrors } from '@/lib/errors';
import { queryKeys } from '@/lib/query-keys';
import { formatDate, initials } from '@/lib/utils';
import { useDocumentTitle } from '@/hooks/use-document-title';
import { accountApi } from './api';

const schema = z.object({
  firstName: z.string().trim().min(1, 'Required').max(100),
  lastName: z.string().trim().min(1, 'Required').max(100),
  jobTitle: z.string().trim().max(120),
  avatarUrl: z.union([
    z.literal(''),
    z.url('Enter a valid URL').startsWith('https://', 'Use an https:// URL'),
  ]),
});

export default function ProfilePage() {
  useDocumentTitle('Profile');
  const { user } = useAuthenticatedMe();
  const qc = useQueryClient();
  const form = useForm<z.infer<typeof schema>>({
    resolver: zodResolver(schema),
    values: {
      firstName: user.firstName,
      lastName: user.lastName,
      jobTitle: user.jobTitle ?? '',
      avatarUrl: user.avatarUrl ?? '',
    },
  });
  const save = useMutation({
    mutationFn: accountApi.updateProfile,
    meta: { silent: true },
    onSuccess: () => {
      toast.success('Profile saved');
      return qc.invalidateQueries({ queryKey: queryKeys.me });
    },
  });
  const onSubmit = form.handleSubmit((v) =>
    save
      .mutateAsync({ ...v, jobTitle: v.jobTitle || null, avatarUrl: v.avatarUrl || null })
      .catch((e) =>
        applyServerFieldErrors(e, form.setError, [
          'firstName',
          'lastName',
          'jobTitle',
          'avatarUrl',
        ]),
      ),
  );
  const avatar = useWatch({ control: form.control, name: 'avatarUrl' });
  return (
    <Card>
      <CardHeader>
        <CardTitle>Profile</CardTitle>
        <CardDescription>
          This information is visible to members of your organizations.
        </CardDescription>
      </CardHeader>
      <form onSubmit={onSubmit} noValidate>
        <CardContent className="grid gap-6">
          <div className="flex items-center gap-4">
            <Avatar className="size-16 text-lg">
              {avatar && <AvatarImage src={avatar} alt="" />}
              <AvatarFallback className="text-lg">{initials(user.fullName)}</AvatarFallback>
            </Avatar>
            <div>
              <div className="flex items-center gap-2 font-medium">
                {user.email}{' '}
                {user.emailVerified ? (
                  <Badge variant="success">Verified</Badge>
                ) : (
                  <Badge variant="warning">Unverified</Badge>
                )}
              </div>
              <div className="text-sm text-muted-foreground">
                Member since {formatDate(user.createdAt)}
              </div>
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="First name" error={form.formState.errors.firstName?.message}>
              <Input autoComplete="given-name" {...form.register('firstName')} />
            </FormField>
            <FormField label="Last name" error={form.formState.errors.lastName?.message}>
              <Input autoComplete="family-name" {...form.register('lastName')} />
            </FormField>
            <FormField label="Job title" error={form.formState.errors.jobTitle?.message}>
              <Input autoComplete="organization-title" {...form.register('jobTitle')} />
            </FormField>
            <FormField
              label="Avatar URL"
              error={form.formState.errors.avatarUrl?.message}
              hint="Link to a square image (https)."
            >
              <Input type="url" {...form.register('avatarUrl')} />
            </FormField>
          </div>
        </CardContent>
        <CardFooter className="mt-5 justify-end border-t pt-5">
          <Button type="submit" loading={save.isPending} disabled={!form.formState.isDirty}>
            Save profile
          </Button>
        </CardFooter>
      </form>
    </Card>
  );
}
