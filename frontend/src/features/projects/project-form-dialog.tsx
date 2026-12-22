import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import type { ProjectDto } from '@keystone/shared';
import { FormField } from '@/components/forms/form-field';
import { PRIORITY_LABEL, PROJECT_STATUS_LABEL } from '@/components/common/labels';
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { applyServerFieldErrors, getErrorMessage } from '@/lib/errors';
import { toast } from 'sonner';
import { useCreateProject, useUpdateProject } from './hooks';

const STATUSES = ['PLANNING', 'ACTIVE', 'ON_HOLD', 'COMPLETED', 'ARCHIVED'] as const;
const PRIORITIES = ['LOW', 'MEDIUM', 'HIGH', 'URGENT'] as const;

const schema = z
  .object({
    name: z.string().trim().min(2, 'At least 2 characters').max(160),
    description: z.string().max(5000).optional(),
    status: z.enum(STATUSES),
    priority: z.enum(PRIORITIES),
    startDate: z.string().optional(),
    dueDate: z.string().optional(),
    budget: z
      .string()
      .regex(/^\d{0,9}(\.\d{0,2})?$/, 'Enter an amount like 1500 or 1500.50')
      .refine((v) => !v || Number(v) <= 20_000_000, 'Budget must be at most 20,000,000')
      .optional(),
  })
  .refine((v) => !v.startDate || !v.dueDate || v.startDate <= v.dueDate, {
    path: ['dueDate'],
    message: 'Due date must be on or after the start date',
  });
type Values = z.infer<typeof schema>;

function toDefaults(p?: ProjectDto): Values {
  return {
    name: p?.name ?? '',
    description: p?.description ?? '',
    status: p?.status ?? 'PLANNING',
    priority: p?.priority ?? 'MEDIUM',
    startDate: p?.startDate ?? '',
    dueDate: p?.dueDate ?? '',
    budget: p?.budgetCents != null ? (p.budgetCents / 100).toString() : '',
  };
}

interface Props {
  orgId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  project?: ProjectDto;
}

export function ProjectFormDialog({ orgId, open, onOpenChange, project }: Props) {
  const create = useCreateProject(orgId);
  const update = useUpdateProject(orgId);
  const form = useForm<Values>({ resolver: zodResolver(schema), values: toDefaults(project) });
  const pending = create.isPending || update.isPending;

  const onSubmit = form.handleSubmit(async (v) => {
    const input = {
      name: v.name,
      description: v.description?.trim() ? v.description.trim() : null,
      status: v.status,
      priority: v.priority,
      startDate: v.startDate || null,
      dueDate: v.dueDate || null,
      budgetCents: v.budget ? Math.round(Number(v.budget) * 100) : null,
    };
    try {
      if (project) await update.mutateAsync({ id: project.id, input });
      else await create.mutateAsync(input);
      onOpenChange(false);
      form.reset(toDefaults());
    } catch (error) {
      if (
        !applyServerFieldErrors(error, form.setError, [
          'name',
          'description',
          'status',
          'priority',
          'startDate',
          'dueDate',
        ])
      )
        toast.error(getErrorMessage(error));
    }
  });

  const errors = form.formState.errors;
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{project ? 'Edit project' : 'New project'}</DialogTitle>
          <DialogDescription>
            {project
              ? 'Update the project details.'
              : 'Projects are visible to everyone in this organization.'}
          </DialogDescription>
        </DialogHeader>
        <form id="project-form" onSubmit={onSubmit} className="grid gap-4" noValidate>
          <FormField label="Name" error={errors.name?.message}>
            <Input autoFocus placeholder="Website relaunch" {...form.register('name')} />
          </FormField>
          <FormField label="Description" error={errors.description?.message}>
            <Textarea
              rows={3}
              placeholder="What is this project about?"
              {...form.register('description')}
            />
          </FormField>
          <div className="grid gap-4 sm:grid-cols-2">
            <Controller
              control={form.control}
              name="status"
              render={({ field }) => (
                <FormField label="Status">
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {STATUSES.map((s) => (
                        <SelectItem key={s} value={s}>
                          {PROJECT_STATUS_LABEL[s]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </FormField>
              )}
            />
            <Controller
              control={form.control}
              name="priority"
              render={({ field }) => (
                <FormField label="Priority">
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {PRIORITIES.map((p) => (
                        <SelectItem key={p} value={p}>
                          {PRIORITY_LABEL[p]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </FormField>
              )}
            />
            <FormField label="Start date" error={errors.startDate?.message}>
              <Input type="date" {...form.register('startDate')} />
            </FormField>
            <FormField label="Due date" error={errors.dueDate?.message}>
              <Input type="date" {...form.register('dueDate')} />
            </FormField>
          </div>
          <FormField label="Budget (USD)" error={errors.budget?.message} hint="Optional">
            <Input inputMode="decimal" placeholder="25000" {...form.register('budget')} />
          </FormField>
        </form>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={pending}>
            Cancel
          </Button>
          <Button type="submit" form="project-form" loading={pending}>
            {project ? 'Save changes' : 'Create project'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
