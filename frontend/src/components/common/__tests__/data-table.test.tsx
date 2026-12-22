import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { DataTable, type Column } from '../data-table';

interface Row {
  id: string;
  name: string;
}
const columns: Column<Row>[] = [
  { id: 'name', header: 'Name', sortKey: 'name', cell: (r) => r.name },
];
const meta = { page: 1, pageSize: 2, total: 3, totalPages: 2 };

describe('DataTable', () => {
  it('renders rows and toggles server-side sorting', async () => {
    const onSort = vi.fn();
    render(
      <DataTable
        caption="People"
        columns={columns}
        rows={[
          { id: '1', name: 'Ada' },
          { id: '2', name: 'Grace' },
        ]}
        getRowId={(r) => r.id}
        sort={{ sortBy: 'name', sortOrder: 'asc' }}
        onSortChange={onSort}
      />,
    );
    expect(screen.getByRole('table', { name: 'People' })).toBeInTheDocument();
    expect(screen.getByText('Grace')).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: /name/i })).toHaveAttribute(
      'aria-sort',
      'ascending',
    );
    await userEvent.click(screen.getByRole('button', { name: /name/i }));
    expect(onSort).toHaveBeenCalledWith('name', 'desc');
  });

  it('paginates', async () => {
    const onPage = vi.fn();
    render(
      <DataTable
        caption="People"
        columns={columns}
        rows={[{ id: '1', name: 'Ada' }]}
        getRowId={(r) => r.id}
        meta={meta}
        onPageChange={onPage}
      />,
    );
    expect(screen.getByText(/Showing/)).toHaveTextContent('Showing 1–2 of 3');
    expect(screen.getByRole('button', { name: 'Previous page' })).toBeDisabled();
    await userEvent.click(screen.getByRole('button', { name: 'Next page' }));
    expect(onPage).toHaveBeenCalledWith(2);
  });

  it('shows loading, empty and error states', async () => {
    const { rerender } = render(
      <DataTable
        caption="People"
        columns={columns}
        rows={undefined}
        isLoading
        getRowId={(r: Row) => r.id}
      />,
    );
    expect(screen.getByLabelText('Loading')).toBeInTheDocument();
    rerender(
      <DataTable
        caption="People"
        columns={columns}
        rows={[]}
        getRowId={(r: Row) => r.id}
        empty={<p>Nobody here</p>}
      />,
    );
    expect(screen.getByText('Nobody here')).toBeInTheDocument();
    const retry = vi.fn();
    rerender(
      <DataTable
        caption="People"
        columns={columns}
        rows={undefined}
        error={new Error('Boom')}
        onRetry={retry}
        getRowId={(r: Row) => r.id}
      />,
    );
    expect(screen.getByRole('alert')).toHaveTextContent('Boom');
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(retry).toHaveBeenCalled();
  });
});
