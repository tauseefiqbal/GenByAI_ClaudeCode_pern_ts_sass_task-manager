import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import type { UserPreferencesDto } from '@keystone/shared';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Separator } from '@/components/ui/separator';
import { useAuthenticatedMe } from '@/features/auth/hooks';
import { useDocumentTitle } from '@/hooks/use-document-title';
import { queryKeys } from '@/lib/query-keys';
import { useUiStore } from '@/stores/ui-store';
import { accountApi } from './api';
import type { MeDto } from '@keystone/shared';

const TIMEZONES = [
  'UTC',
  'America/New_York',
  'America/Chicago',
  'America/Los_Angeles',
  'Europe/London',
  'Europe/Berlin',
  'Asia/Karachi',
  'Asia/Kolkata',
  'Asia/Singapore',
  'Asia/Tokyo',
  'Australia/Sydney',
];

function Row({
  id,
  title,
  description,
  children,
}: {
  id: string;
  title: string;
  description: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <Label htmlFor={id}>{title}</Label>
        <p className="mt-1 text-sm text-muted-foreground">{description}</p>
      </div>
      {children}
    </div>
  );
}

export default function PreferencesPage() {
  useDocumentTitle('Preferences');
  const me = useAuthenticatedMe();
  const qc = useQueryClient();
  const setTheme = useUiStore((s) => s.setTheme);
  const prefs = me.preferences;
  // Optimistic: update the cached `me` immediately, roll back if the server rejects it.
  const save = useMutation({
    mutationFn: accountApi.updatePreferences,
    onMutate: async (patch: Partial<UserPreferencesDto>) => {
      await qc.cancelQueries({ queryKey: queryKeys.me });
      const previous = qc.getQueryData<MeDto>(queryKeys.me);
      if (previous)
        qc.setQueryData<MeDto>(queryKeys.me, {
          ...previous,
          preferences: { ...previous.preferences, ...patch },
        });
      return { previous };
    },
    onError: (_e, _p, ctx) => ctx?.previous && qc.setQueryData(queryKeys.me, ctx.previous),
    onSuccess: () => toast.success('Preferences saved'),
    onSettled: () => qc.invalidateQueries({ queryKey: queryKeys.me }),
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle>Preferences</CardTitle>
        <CardDescription>Personalise how Keystone looks and communicates.</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-6">
        <Row id="theme" title="Theme" description="Choose light, dark or follow your system.">
          <Select
            value={prefs.theme}
            onValueChange={(v) => {
              const theme = v as UserPreferencesDto['theme'];
              setTheme(theme.toLowerCase() as 'light' | 'dark' | 'system');
              save.mutate({ theme });
            }}
          >
            <SelectTrigger id="theme" className="w-44">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="LIGHT">Light</SelectItem>
              <SelectItem value="DARK">Dark</SelectItem>
              <SelectItem value="SYSTEM">System</SelectItem>
            </SelectContent>
          </Select>
        </Row>
        <Separator />
        <Row id="timezone" title="Timezone" description="Used for dates in emails and reports.">
          <Select value={prefs.timezone} onValueChange={(timezone) => save.mutate({ timezone })}>
            <SelectTrigger id="timezone" className="w-56">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {[...new Set([prefs.timezone, ...TIMEZONES])].map((tz) => (
                <SelectItem key={tz} value={tz}>
                  {tz}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Row>
        <Separator />
        <Row
          id="email-notifications"
          title="Email notifications"
          description="Receive important account and organization updates by email."
        >
          <Switch
            id="email-notifications"
            checked={prefs.emailNotifications}
            onCheckedChange={(emailNotifications) => save.mutate({ emailNotifications })}
          />
        </Row>
        <Separator />
        <Row
          id="product-updates"
          title="Product updates"
          description="Occasional news about new features."
        >
          <Switch
            id="product-updates"
            checked={prefs.productUpdates}
            onCheckedChange={(productUpdates) => save.mutate({ productUpdates })}
          />
        </Row>
      </CardContent>
    </Card>
  );
}
