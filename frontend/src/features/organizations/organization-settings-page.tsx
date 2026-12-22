import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { toast } from 'sonner';
import { useNavigate } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { PageHeader } from '@/components/common/page-header';
import { FormField } from '@/components/forms/form-field';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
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
import { ConfirmDialog } from '@/components/common/confirm-dialog';
import { useAuthenticatedMe } from '@/features/auth/hooks';
import { membersApi } from '@/features/members/api';
import { applyServerFieldErrors, getErrorMessage } from '@/lib/errors';
import { queryKeys } from '@/lib/query-keys';
import {
  useDeleteOrganization,
  useLeaveOrganization,
  useOrgId,
  usePermissions,
  useTransferOwnership,
  useUpdateOrganization,
} from './hooks';

const schema = z.object({
  name: z.string().trim().min(2, 'At least 2 characters').max(120),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .min(3, 'At least 3 characters')
    .max(60)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Lowercase letters, numbers and single hyphens only'),
});

function GeneralCard({
  orgId,
  name,
  slug,
  editable,
}: {
  orgId: string;
  name: string;
  slug: string;
  editable: boolean;
}) {
  const update = useUpdateOrganization(orgId);
  const form = useForm<z.infer<typeof schema>>({
    resolver: zodResolver(schema),
    values: { name, slug },
  });
  const onSubmit = form.handleSubmit(async (v) => {
    try {
      await update.mutateAsync(v);
      toast.success('Organization updated');
    } catch (error) {
      if (!applyServerFieldErrors(error, form.setError, ['name', 'slug']))
        form.setError('slug', { message: getErrorMessage(error) });
    }
  });
  return (
    <Card>
      <CardHeader>
        <CardTitle>General</CardTitle>
        <CardDescription>Your organization's name and URL identifier.</CardDescription>
      </CardHeader>
      <form onSubmit={onSubmit} noValidate>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <FormField label="Organization name" error={form.formState.errors.name?.message}>
            <Input disabled={!editable} {...form.register('name')} />
          </FormField>
          <FormField
            label="Slug"
            error={form.formState.errors.slug?.message}
            hint="Used in URLs and integrations."
          >
            <Input disabled={!editable} {...form.register('slug')} />
          </FormField>
        </CardContent>
        {editable && (
          <CardFooter className="mt-5 justify-end border-t pt-5">
            <Button type="submit" loading={update.isPending} disabled={!form.formState.isDirty}>
              Save changes
            </Button>
          </CardFooter>
        )}
      </form>
    </Card>
  );
}

function TransferCard({ orgId }: { orgId: string }) {
  const me = useAuthenticatedMe();
  const [target, setTarget] = useState('');
  const [open, setOpen] = useState(false);
  const transfer = useTransferOwnership(orgId);
  const members = useQuery({
    queryKey: queryKeys.members(orgId, { transfer: true }),
    queryFn: () =>
      membersApi.list(orgId, { page: 1, pageSize: 100, sortBy: 'name', sortOrder: 'asc' }),
    enabled: open,
  });
  const candidates = (members.data?.items ?? []).filter((m) => m.userId !== me.user.id);
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <div className="font-medium">Transfer ownership</div>
        <p className="text-sm text-muted-foreground">
          Make another member the owner. You will become an admin.
        </p>
      </div>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogTrigger asChild>
          <Button variant="outline">Transfer</Button>
        </DialogTrigger>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Transfer ownership</DialogTitle>
            <DialogDescription>
              The new owner gets full control, including billing and deletion.
            </DialogDescription>
          </DialogHeader>
          <Select value={target} onValueChange={setTarget}>
            <SelectTrigger className="w-full" aria-label="New owner">
              <SelectValue
                placeholder={members.isPending ? 'Loading members…' : 'Choose a member'}
              />
            </SelectTrigger>
            <SelectContent>
              {candidates.map((m) => (
                <SelectItem key={m.userId} value={m.userId}>
                  {m.fullName} · {m.email}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button
              disabled={!target}
              loading={transfer.isPending}
              onClick={() =>
                transfer.mutate(target, {
                  onSuccess: () => {
                    toast.success('Ownership transferred');
                    setOpen(false);
                  },
                })
              }
            >
              Transfer ownership
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function DeleteOrg({ orgId, name }: { orgId: string; name: string }) {
  const [confirm, setConfirm] = useState('');
  const del = useDeleteOrganization(orgId);
  const navigate = useNavigate();
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <div className="font-medium">Delete organization</div>
        <p className="text-sm text-muted-foreground">
          Removes access for every member. Cancel paid plans first.
        </p>
      </div>
      <ConfirmDialog
        trigger={<Button variant="destructive">Delete organization</Button>}
        title={`Delete ${name}?`}
        description={
          <span className="grid gap-3">
            <span>
              This removes the organization for all members. Type <strong>{name}</strong> to
              confirm.
            </span>
            <Input
              aria-label="Confirm organization name"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
            />
          </span>
        }
        confirmLabel="Delete permanently"
        destructive
        onConfirm={async () => {
          if (confirm !== name) {
            toast.error('The name does not match');
            throw new Error('mismatch');
          }
          await del.mutateAsync(confirm);
          toast.success('Organization deleted');
          navigate('/app', { replace: true });
        }}
      />
    </div>
  );
}

export default function OrganizationSettingsPage() {
  const orgId = useOrgId();
  const me = useAuthenticatedMe();
  const { can, membership } = usePermissions();
  const leave = useLeaveOrganization(orgId);
  const navigate = useNavigate();
  if (!membership) return null;
  const org = membership.organization;
  const isOwner = org.ownerId === me.user.id;

  return (
    <>
      <PageHeader title="Organization settings" description="Configure your organization." />
      <div className="grid gap-6">
        <GeneralCard
          orgId={orgId}
          name={org.name}
          slug={org.slug}
          editable={can('organization:update')}
        />
        <Card className="border-destructive/40">
          <CardHeader>
            <CardTitle className="text-destructive">Danger zone</CardTitle>
            <CardDescription>Consequential and potentially irreversible actions.</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-6">
            {can('organization:transfer') && <TransferCard orgId={orgId} />}
            {!isOwner && (
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <div className="font-medium">Leave organization</div>
                  <p className="text-sm text-muted-foreground">
                    You will lose access until invited again.
                  </p>
                </div>
                <ConfirmDialog
                  trigger={<Button variant="outline">Leave</Button>}
                  title={`Leave ${org.name}?`}
                  description="You will immediately lose access to this organization."
                  confirmLabel="Leave organization"
                  destructive
                  onConfirm={async () => {
                    await leave.mutateAsync();
                    navigate('/app', { replace: true });
                  }}
                />
              </div>
            )}
            {can('organization:delete') && <DeleteOrg orgId={orgId} name={org.name} />}
          </CardContent>
        </Card>
      </div>
    </>
  );
}
