import { cn } from '@/lib/utils';

export function Logo({
  className,
  collapsed = false,
}: {
  className?: string;
  collapsed?: boolean;
}) {
  return (
    <span className={cn('inline-flex items-center gap-2 font-semibold tracking-tight', className)}>
      <svg viewBox="0 0 32 32" className="size-7 shrink-0" aria-hidden>
        <rect width="32" height="32" rx="8" className="fill-primary" />
        <path d="M16 6 26 16 16 26 6 16Z" fill="none" stroke="white" strokeWidth="2.5" />
        <path d="M16 11 21 16 16 21 11 16Z" fill="white" />
      </svg>
      {!collapsed && <span className="text-[15px]">Keystone</span>}
    </span>
  );
}
