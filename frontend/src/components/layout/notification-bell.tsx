import { Bell } from 'lucide-react';
import { Link } from 'react-router';
import { Button } from '@/components/ui/button';
import { useUnreadCount } from '@/features/notifications/hooks';

export function NotificationBell() {
  const { data: count = 0 } = useUnreadCount();
  return (
    <Button variant="ghost" size="icon" asChild>
      <Link
        to="/app/notifications"
        aria-label={count ? `Notifications (${count} unread)` : 'Notifications'}
        className="relative"
      >
        <Bell />
        {count > 0 && (
          <span
            className="absolute top-1 right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-semibold text-white tabular-nums"
            aria-hidden
          >
            {count > 99 ? '99+' : count}
          </span>
        )}
      </Link>
    </Button>
  );
}
