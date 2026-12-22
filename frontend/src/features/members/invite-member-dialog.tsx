import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { UserPlus } from 'lucide-react';
import {
  ASSIGNABLE_ROLES,
  ROLE_DESCRIPTIONS,
  ROLE_LABELS,
  ROLE_LEVELS,
  type OrgRole,
} from '@keystone/shared';
import { FormField } from '@/components/forms/form-field';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { applyServerFieldErrors, getErrorMessage } from '@/lib/errors';
import { useInviteMember } from './hooks';

const schema = z.object({
  email: z.email('Enter a valid email address'),
  role: z.enum(['ADMIN', 'MANAGER', 'MEMBER', 'VIEWER']),
});
type Values = z.infer<typeof schema>;

export function InviteMemberDialog({
  orgId,
  actorLevel,
  disabledReason,
}: {
  orgId: string;
  actorLevel: number;
  disabledReason?: string;
}) {
  const [open, setOpen] = useState(false);
  const invite = useInviteMember(orgId);
  const roles = ASSIGNABLE_ROLES.filter((r) => ROLE_LEVELS[r] < actorLevel);
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { email: '', role: 'MEMBER' },
  });

  const onSubmit = form.handleSubmit(async (v) => {
    try {
      await invite.mutateAsync(v);
      form.reset();
      setOpen(false);
    } catch (error) {
      if (!applyServerFieldErrors(error, form.setError, ['email', 'role']))
        form.setError('root', { message: getErrorMessage(error) });
    }
  });

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button disabled={Boolean(disabledReason)} title={disabledReason}>
          <UserPlus /> Invite member
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Invite a teammate</DialogTitle>
          <DialogDescription>
            They will receive an email with a link to join. Invitations expire after 7 days.
          </DialogDescription>
        </DialogHeader>
        <form id="invite-form" onSubmit={onSubmit} className="grid gap-4" noValidate>
          {form.formState.errors.root && (
            <p
              role="alert"
              className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive"
            >
              {form.formState.errors.root.message}
            </p>
          )}
          <FormField label="Email address" error={form.formState.errors.email?.message}>
            <Input
              type="email"
              autoFocus
              placeholder="teammate@company.com"
              {...form.register('email')}
            />
          </FormField>
          <Controller
            control={form.control}
            name="role"
            render={({ field }) => (
              <FormField label="Role" hint={ROLE_DESCRIPTIONS[field.value as OrgRole]}>
                <Select value={field.value} onValueChange={field.onChange}>
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {roles.map((r) => (
                      <SelectItem key={r} value={r}>
                        {ROLE_LABELS[r]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </FormField>
            )}
          />
        </form>
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)}>
            Cancel
          </Button>
          <Button type="submit" form="invite-form" loading={invite.isPending}>
            Send invitation
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
