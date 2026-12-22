import { Suspense } from 'react';
import { Outlet } from 'react-router';
import { CheckCircle2 } from 'lucide-react';
import { Logo } from '@/components/common/logo';
import { ThemeToggle } from '@/components/common/theme-toggle';
import { FullPageLoader } from '@/components/common/states';

const POINTS = [
  'Multi-tenant workspaces with strict data isolation',
  'Granular roles and permissions for every team',
  'Plans, trials and usage tracking built in',
];

export function AuthLayout() {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[1fr_1.05fr]">
      <div className="flex flex-col px-6 py-8 sm:px-12">
        <div className="flex items-center justify-between">
          <Logo />
          <ThemeToggle />
        </div>
        <main className="flex flex-1 items-center justify-center py-10">
          <div className="w-full max-w-sm">
            <Suspense fallback={<FullPageLoader />}>
              <Outlet />
            </Suspense>
          </div>
        </main>
        <p className="text-center text-xs text-muted-foreground">
          © {new Date().getFullYear()} Keystone. All rights reserved.
        </p>
      </div>
      <aside
        className="relative hidden overflow-hidden bg-[oklch(0.22_0.06_277)] p-12 text-white lg:flex lg:flex-col lg:justify-between"
        aria-hidden
      >
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_20%_20%,oklch(0.55_0.2_277/0.55),transparent_55%),radial-gradient(circle_at_85%_75%,oklch(0.6_0.15_200/0.35),transparent_50%)]" />
        <div className="absolute inset-0 bg-[linear-gradient(to_right,rgb(255_255_255/0.05)_1px,transparent_1px),linear-gradient(to_bottom,rgb(255_255_255/0.05)_1px,transparent_1px)] bg-[size:48px_48px]" />
        <div className="relative text-sm font-medium text-white/70">Keystone Platform</div>
        <div className="relative max-w-md space-y-6">
          <h2 className="text-3xl leading-tight font-semibold tracking-tight">
            The operating system for teams that ship.
          </h2>
          <ul className="space-y-3 text-white/80">
            {POINTS.map((p) => (
              <li key={p} className="flex items-start gap-3">
                <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-[oklch(0.8_0.12_277)]" />
                {p}
              </li>
            ))}
          </ul>
        </div>
        <div className="relative rounded-xl border border-white/10 bg-white/5 p-5 text-sm text-white/80 backdrop-blur">
          “We consolidated four tools into Keystone and our onboarding time dropped by half.”
          <div className="mt-3 text-xs text-white/60">— Operations lead, early access customer</div>
        </div>
      </aside>
    </div>
  );
}
