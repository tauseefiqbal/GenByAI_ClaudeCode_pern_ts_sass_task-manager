import { useState } from 'react';
import { Link } from 'react-router';
import {
  Bell,
  BellOff,
  Building2,
  CheckCheck,
  CreditCard,
  FolderKanban,
  Inbox,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import type { NotificationCategory } from '@keystone/shared';
import { PageHeader } from '@/components/common/page-header';
import { Pagination } from '@/components/common/data-table';
import { EmptyState, ErrorState, TableSkeleton } from '@/components/common/states';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { cn, formatRelative } from '@/lib/utils';
import { useDeleteNotification, useMarkRead, useNotifications } from './hooks';

const ICON: Record<NotificationCategory, typeof Bell> = {
  SYSTEM: Bell,
  ORGANIZATION: Building2,
  INVITATION: Inbox,
  BILLING: CreditCard,
  SECURITY: ShieldAlert,
  PROJECT: FolderKanban,
};

export default function NotificationsPage() {
  const [filter, setFilter] = useState<'all' | 'unread'>('all');
  const [page, setPage] = useState(1);
  const { data, isPending, error, refetch } = useNotifications({
    page,
    pageSize: 15,
    unread: filter === 'unread' ? true : undefined,
  });
  const markRead = useMarkRead();
  const remove = useDeleteNotification();

  return (
    <>
      <PageHeader
        title="Notifications"
        description="Updates about your account, organizations and billing."
        actions={
          <Button
            variant="outline"
            onClick={() => markRead.mutate('all')}
            disabled={!data?.meta.unreadCount}
          >
            <CheckCheck /> Mark all as read
          </Button>
        }
      />
      <Tabs
        value={filter}
        onValueChange={(v) => {
          setFilter(v as 'all' | 'unread');
          setPage(1);
        }}
        className="mb-4"
      >
        <TabsList>
          <TabsTrigger value="all">All</TabsTrigger>
          <TabsTrigger value="unread">
            Unread{' '}
            {data?.meta.unreadCount ? (
              <span className="tabular-nums text-muted-foreground">{data.meta.unreadCount}</span>
            ) : null}
          </TabsTrigger>
        </TabsList>
      </Tabs>
      {error ? (
        <ErrorState error={error} onRetry={() => void refetch()} />
      ) : isPending ? (
        <Card className="py-0">
          <TableSkeleton rows={5} columns={2} />
        </Card>
      ) : data.items.length === 0 ? (
        <EmptyState
          icon={BellOff}
          title={filter === 'unread' ? "You're all caught up" : 'No notifications yet'}
          description="We'll let you know when something needs your attention."
        />
      ) : (
        <Card className="gap-0 overflow-hidden py-0">
          <ul className="divide-y">
            {data.items.map((n) => {
              const Icon = ICON[n.category];
              return (
                <li key={n.id} className={cn('group flex gap-4 p-4', !n.readAt && 'bg-accent/30')}>
                  <div
                    className={cn(
                      'flex size-9 shrink-0 items-center justify-center rounded-full',
                      n.category === 'SECURITY'
                        ? 'bg-destructive/10 text-destructive'
                        : 'bg-accent text-accent-foreground',
                    )}
                  >
                    <Icon className="size-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      {!n.readAt && (
                        <span className="size-2 rounded-full bg-primary" aria-label="Unread" />
                      )}
                      <span className="font-medium">{n.title}</span>
                    </div>
                    <p className="text-sm text-muted-foreground">{n.body}</p>
                    <div className="mt-1 flex items-center gap-3 text-xs text-muted-foreground">
                      <time dateTime={n.createdAt}>{formatRelative(n.createdAt)}</time>
                      {n.link && (
                        <Link
                          to={n.link}
                          onClick={() => !n.readAt && markRead.mutate(n.id)}
                          className="font-medium text-primary hover:underline"
                        >
                          View
                        </Link>
                      )}
                    </div>
                  </div>
                  <div className="flex items-start gap-1 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 sm:focus-within:opacity-100">
                    {!n.readAt && (
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        aria-label="Mark as read"
                        onClick={() => markRead.mutate(n.id)}
                      >
                        <CheckCheck />
                      </Button>
                    )}
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label="Delete notification"
                      onClick={() => remove.mutate(n.id)}
                    >
                      <Trash2 />
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
          <Pagination meta={data.meta} onPageChange={setPage} />
        </Card>
      )}
    </>
  );
}
