import type { UsageItemDto } from '@keystone/shared';
import { Progress } from '@/components/ui/progress';
import { cn } from '@/lib/utils';

const LABEL: Record<UsageItemDto['metric'], string> = {
  members: 'Members & invitations',
  projects: 'Projects',
};

export function UsageMeter({ item }: { item: UsageItemDto }) {
  const pct = item.limit ? Math.min(100, Math.round((item.used / item.limit) * 100)) : 0;
  const tone = pct >= 100 ? 'bg-destructive' : pct >= 80 ? 'bg-warning' : 'bg-primary';
  return (
    <div className="space-y-2">
      <div className="flex items-baseline justify-between text-sm">
        <span className="font-medium">{LABEL[item.metric]}</span>
        <span className="text-muted-foreground tabular-nums">
          {item.used} / {item.limit ?? '∞'}
        </span>
      </div>
      <Progress
        value={item.limit ? pct : 4}
        indicatorClassName={cn(item.limit ? tone : 'bg-success')}
        aria-label={`${LABEL[item.metric]} usage`}
      />
    </div>
  );
}
