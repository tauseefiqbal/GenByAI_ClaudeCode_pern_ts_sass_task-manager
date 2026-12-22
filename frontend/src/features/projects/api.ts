import type { ProjectDto, ProjectPriority, ProjectStatus, SortOrder } from '@keystone/shared';
import { api, cleanParams, unwrap, unwrapPage } from '@/lib/api-client';

export interface ProjectListParams {
  page: number;
  pageSize: number;
  search?: string;
  status?: ProjectStatus;
  priority?: ProjectPriority;
  sortBy: 'createdAt' | 'updatedAt' | 'name' | 'dueDate' | 'priority' | 'status';
  sortOrder: SortOrder;
}

export interface ProjectInput {
  name: string;
  description?: string | null;
  status?: ProjectStatus;
  priority?: ProjectPriority;
  startDate?: string | null;
  dueDate?: string | null;
  budgetCents?: number | null;
}

export const projectsApi = {
  list: (orgId: string, params: ProjectListParams) =>
    unwrapPage<ProjectDto>(
      api.get(`/organizations/${orgId}/projects`, { params: cleanParams(params) }),
    ),
  create: (orgId: string, input: ProjectInput) =>
    unwrap<ProjectDto>(api.post(`/organizations/${orgId}/projects`, input)),
  update: (orgId: string, id: string, input: Partial<ProjectInput>) =>
    unwrap<ProjectDto>(api.patch(`/organizations/${orgId}/projects/${id}`, input)),
  remove: (orgId: string, id: string) =>
    unwrap<null>(api.delete(`/organizations/${orgId}/projects/${id}`)),
  async exportCsv(orgId: string, params: Partial<ProjectListParams>) {
    const res = await api.get<Blob>(`/organizations/${orgId}/projects/export`, {
      params: cleanParams(params),
      responseType: 'blob',
    });
    const url = URL.createObjectURL(res.data);
    const a = Object.assign(document.createElement('a'), {
      href: url,
      download: `projects-${new Date().toISOString().slice(0, 10)}.csv`,
    });
    a.click();
    URL.revokeObjectURL(url);
  },
};
