import { useState } from 'react';
import { Check, ChevronsUpDown, Plus } from 'lucide-react';
import { useNavigate } from 'react-router';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useActiveOrganization, useSwitchOrganization } from '@/features/organizations/hooks';
import { CreateOrganizationDialog } from '@/features/organizations/create-organization-dialog';
import { cn, initials } from '@/lib/utils';
import { ROLE_LABELS } from '@keystone/shared';

function OrgMark({ name }: { name: string }) {
  return (
    <span
      className="flex size-7 shrink-0 items-center justify-center rounded-md bg-primary/12 text-xs font-bold text-primary dark:bg-primary/20"
      aria-hidden
    >
      {initials(name)}
    </span>
  );
}

export function OrgSwitcher({ collapsed = false }: { collapsed?: boolean }) {
  const { summary, memberships } = useActiveOrganization();
  const switchOrg = useSwitchOrganization();
  const navigate = useNavigate();
  const [createOpen, setCreateOpen] = useState(false);
  if (!summary) return null;

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          className={cn(
            'flex w-full items-center gap-2.5 rounded-lg border border-sidebar-border bg-background/60 p-1.5 text-left text-sm shadow-xs transition-colors hover:bg-sidebar-accent/50 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
            collapsed && 'justify-center border-0 bg-transparent p-1 shadow-none',
          )}
          aria-label={`Current organization: ${summary.organizationName}. Switch organization`}
        >
          <OrgMark name={summary.organizationName} />
          {!collapsed && (
            <>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">{summary.organizationName}</span>
                <span className="block truncate text-xs text-muted-foreground">
                  {summary.planCode.charAt(0) + summary.planCode.slice(1).toLowerCase()} plan
                </span>
              </span>
              <ChevronsUpDown className="size-4 text-muted-foreground" aria-hidden />
            </>
          )}
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="w-64">
          <DropdownMenuLabel>Organizations</DropdownMenuLabel>
          {memberships.map((m) => (
            <DropdownMenuItem
              key={m.organizationId}
              onSelect={() => {
                switchOrg(m.organizationId);
                navigate('/app');
              }}
            >
              <OrgMark name={m.organizationName} />
              <span className="min-w-0 flex-1">
                <span className="block truncate">{m.organizationName}</span>
                <span className="block text-xs text-muted-foreground">{ROLE_LABELS[m.role]}</span>
              </span>
              {m.organizationId === summary.organizationId && (
                <Check className="size-4" aria-label="Current" />
              )}
            </DropdownMenuItem>
          ))}
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={() => setCreateOpen(true)}>
            <Plus /> Create organization
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <CreateOrganizationDialog open={createOpen} onOpenChange={setCreateOpen} />
    </>
  );
}
