import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import type { PageResult } from '@/lib/api-client';
import type { ProjectDto } from '@keystone/shared';
import { queryKeys } from '@/lib/query-keys';
import { projectsApi, type ProjectInput, type ProjectListParams } from './api';

export function useProjects(orgId: string, params: ProjectListParams) {
  return useQuery({
    queryKey: queryKeys.projects(orgId, params),
    queryFn: () => projectsApi.list(orgId, params),
    placeholderData: keepPreviousData,
  });
}

function useInvalidateProjects(orgId: string) {
  const qc = useQueryClient();
  return () =>
    Promise.all([
      qc.invalidateQueries({ queryKey: queryKeys.projectsAll(orgId) }),
      qc.invalidateQueries({ queryKey: queryKeys.dashboard(orgId) }),
      qc.invalidateQueries({ queryKey: queryKeys.subscription(orgId) }),
    ]);
}

export function useCreateProject(orgId: string) {
  const invalidate = useInvalidateProjects(orgId);
  return useMutation({
    mutationFn: (input: ProjectInput) => projectsApi.create(orgId, input),
    meta: { silent: true },
    onSuccess: () => {
      toast.success('Project created');
      return invalidate();
    },
  });
}

export function useUpdateProject(orgId: string) {
  const invalidate = useInvalidateProjects(orgId);
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: Partial<ProjectInput> }) =>
      projectsApi.update(orgId, id, input),
    meta: { silent: true },
    onSuccess: () => {
      toast.success('Project updated');
      return invalidate();
    },
  });
}

/** Optimistic delete: removes the row from every cached page immediately, restoring on error. */
export function useDeleteProject(orgId: string) {
  const qc = useQueryClient();
  const invalidate = useInvalidateProjects(orgId);
  return useMutation({
    mutationFn: (id: string) => projectsApi.remove(orgId, id),
    onMutate: async (id) => {
      await qc.cancelQueries({ queryKey: queryKeys.projectsAll(orgId) });
      const snapshot = qc.getQueriesData<PageResult<ProjectDto>>({
        queryKey: queryKeys.projectsAll(orgId),
      });
      qc.setQueriesData<PageResult<ProjectDto>>(
        { queryKey: queryKeys.projectsAll(orgId) },
        (old) =>
          old
            ? {
                items: old.items.filter((p) => p.id !== id),
                meta: { ...old.meta, total: Math.max(0, old.meta.total - 1) },
              }
            : old,
      );
      return { snapshot };
    },
    onError: (_e, _id, ctx) => ctx?.snapshot.forEach(([key, data]) => qc.setQueryData(key, data)),
    onSuccess: () => toast.success('Project deleted'),
    onSettled: invalidate,
  });
}
