import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useNavigate } from 'react-router';
import { toast } from 'sonner';
import { FormField } from '@/components/forms/form-field';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { getErrorMessage } from '@/lib/errors';
import { useCreateOrganization } from './hooks';

const organizationSchema = z.object({
  name: z.string().trim().min(2, 'At least 2 characters').max(120),
});

export function CreateOrganizationForm({
  onCreated,
  submitLabel = 'Create organization',
}: {
  onCreated?: () => void;
  submitLabel?: string;
}) {
  const create = useCreateOrganization();
  const navigate = useNavigate();
  const form = useForm<z.infer<typeof organizationSchema>>({
    resolver: zodResolver(organizationSchema),
    defaultValues: { name: '' },
  });
  const onSubmit = form.handleSubmit(async (values) => {
    try {
      const org = await create.mutateAsync(values);
      toast.success(`${org.name} is ready`);
      onCreated?.();
      navigate('/app');
    } catch (error) {
      form.setError('name', { message: getErrorMessage(error) });
    }
  });
  return (
    <form onSubmit={onSubmit} className="grid gap-4" noValidate>
      <FormField
        label="Organization name"
        error={form.formState.errors.name?.message}
        hint="You can change this later in settings."
      >
        <Input placeholder="Acme Inc." autoFocus {...form.register('name')} />
      </FormField>
      <Button type="submit" loading={create.isPending}>
        {submitLabel}
      </Button>
    </form>
  );
}

export function CreateOrganizationDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Create organization</DialogTitle>
          <DialogDescription>
            Organizations keep data, members and billing separate. You will be the owner.
          </DialogDescription>
        </DialogHeader>
        <CreateOrganizationForm onCreated={() => onOpenChange(false)} />
        <DialogFooter />
      </DialogContent>
    </Dialog>
  );
}
