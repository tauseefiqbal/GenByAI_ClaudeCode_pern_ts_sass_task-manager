export interface PaginationMeta {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export interface ApiSuccess<T, M = Record<string, unknown>> {
  success: true;
  message: string;
  data: T;
  meta?: M;
}

export interface ApiFieldError {
  path: string;
  message: string;
  code?: string;
}

export interface ApiErrorBody {
  success: false;
  message: string;
  code: string;
  errors: ApiFieldError[];
  requestId?: string;
}

export type Paginated<T> = ApiSuccess<T[], PaginationMeta>;

export type SortOrder = 'asc' | 'desc';

export interface ListQuery {
  page?: number;
  pageSize?: number;
  search?: string;
  sortBy?: string;
  sortOrder?: SortOrder;
}
