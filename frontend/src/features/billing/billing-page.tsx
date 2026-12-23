import { useState } from 'react';
import { useSearchParams } from 'react-router';
import { Check, CreditCard, ExternalLink, Info, Receipt } from 'lucide-react';
import { FEATURES, type BillingInterval, type PlanDto } from '@keystone/shared';
import { PageHeader } from '@/components/common/page-header';
import { SubscriptionStatusBadge } from '@/components/common/badges';
import { ConfirmDialog } from '@/components/common/confirm-dialog';
import { EmptyState, ErrorState } from '@/components/common/states';
import { UsageMeter } from '@/components/common/usage-meter';
import { Pagination } from '@/components/common/data-table';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useOrgId, usePermissions } from '@/features/organizations/hooks';
import { cn, formatCurrency, formatDate } from '@/lib/utils';
import { useBillingActions, usePayments, usePlans, useSubscription } from './hooks';

function planBullets(plan: PlanDto): string[] {
  return [
    plan.maxMembers === null ? 'Unlimited members' : `Up to ${plan.maxMembers} members`,
    plan.maxProjects === null ? 'Unlimited projects' : `Up to ${plan.maxProjects} projects`,
    ...plan.features.map((f) => FEATURES[f]),
    'Role-based access control',
  ];
}

export default function BillingPage() {
  const orgId = useOrgId();
  const { can } = usePermissions();
  const canManage = can('billing:manage');
  const [params] = useSearchParams();
  const [interval, setInterval] = useState<BillingInterval>('MONTH');
  const [page, setPage] = useState(1);
  const plans = usePlans();
  const sub = useSubscription(orgId);
  const payments = usePayments(orgId, page);
  const actions = useBillingActions(orgId);
  const checkoutState = params.get('checkout');

  if (sub.error || plans.error)
    return (
      <ErrorState
        error={sub.error ?? plans.error}
        onRetry={() => {
          void sub.refetch();
          void plans.refetch();
        }}
      />
    );

  const s = sub.data;
  const current = s?.effectivePlanCode;

  const planAction = (plan: PlanDto) => {
    if (!s || !canManage) return null;
    const isCurrent = plan.code === current && !s.cancelAtPeriodEnd;
    if (isCurrent)
      return (
        <Button variant="outline" className="w-full" disabled>
          Current plan
        </Button>
      );
    if (plan.code === 'FREE') {
      return (
        <ConfirmDialog
          trigger={
            <Button variant="outline" className="w-full">
              Downgrade to Free
            </Button>
          }
          title="Downgrade to Free?"
          description={
            s.status === 'TRIALING' && !s.hasPaymentMethod
              ? 'Your trial ends immediately and premium features are disabled.'
              : 'Your subscription stays active until the end of the billing period, then moves to Free.'
          }
          confirmLabel="Downgrade"
          destructive
          onConfirm={() => actions.changePlan.mutateAsync({ plan: 'FREE', interval: 'MONTH' })}
        />
      );
    }
    const paidActive = s.hasPaymentMethod && s.status !== 'TRIALING' && current !== 'FREE';
    if (paidActive)
      return (
        <Button
          className="w-full"
          loading={actions.changePlan.isPending}
          onClick={() => actions.changePlan.mutate({ plan: plan.code, interval })}
        >
          Switch to {plan.name}
        </Button>
      );
    return (
      <div className="grid w-full gap-2">
        {plan.checkoutAvailable ? (
          <Button
            className="w-full"
            loading={actions.checkout.isPending && actions.checkout.variables?.plan === plan.code}
            onClick={() => actions.checkout.mutate({ plan: plan.code, interval })}
          >
            Upgrade to {plan.name}
          </Button>
        ) : (
          <Button className="w-full" disabled title="Online checkout is not configured">
            Checkout unavailable
          </Button>
        )}
        {s.trialAvailable && plan.trialDays > 0 && (
          <Button
            variant="outline"
            className="w-full"
            loading={actions.startTrial.isPending && actions.startTrial.variables === plan.code}
            onClick={() => actions.startTrial.mutate(plan.code)}
          >
            Start {plan.trialDays}-day free trial
          </Button>
        )}
      </div>
    );
  };

  return (
    <>
      <PageHeader
        title="Billing"
        description="Manage your plan, usage and invoices."
        actions={
          canManage && s?.hasPaymentMethod ? (
            <Button
              variant="outline"
              loading={actions.portal.isPending}
              onClick={() => actions.portal.mutate()}
            >
              <CreditCard /> Payment methods <ExternalLink className="size-3" />
            </Button>
          ) : null
        }
      />
      {checkoutState === 'success' && (
        <p
          role="status"
          className="mb-4 rounded-lg border border-success/30 bg-success/10 p-3 text-sm"
        >
          Checkout complete. Your plan updates as soon as Stripe confirms the payment.
        </p>
      )}
      {checkoutState === 'canceled' && (
        <p role="status" className="mb-4 rounded-lg border bg-muted p-3 text-sm">
          Checkout was canceled — no changes were made.
        </p>
      )}
      {s && !s.billingProviderConfigured && canManage && (
        <p className="mb-4 flex items-start gap-2 rounded-lg border bg-muted/50 p-3 text-sm text-muted-foreground">
          <Info className="mt-0.5 size-4 shrink-0" /> Online payments are not configured for this
          environment. Trials are available; paid upgrades require Stripe credentials.
        </p>
      )}

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Current plan</CardTitle>
            <CardDescription>Your organization's subscription</CardDescription>
            {s && canManage && s.cancelAtPeriodEnd && (
              <CardAction>
                <Button
                  size="sm"
                  loading={actions.resume.isPending}
                  onClick={() => actions.resume.mutate()}
                >
                  Resume subscription
                </Button>
              </CardAction>
            )}
          </CardHeader>
          <CardContent>
            {!s ? (
              <Skeleton className="h-20" />
            ) : (
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-2xl font-semibold">{s.plan.name}</span>
                    <SubscriptionStatusBadge status={s.status} />
                    {s.cancelAtPeriodEnd && (
                      <Badge variant="warning">Cancels {formatDate(s.currentPeriodEnd)}</Badge>
                    )}
                  </div>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {s.status === 'TRIALING' && s.trialEndsAt
                      ? `Trial ends ${formatDate(s.trialEndsAt)}`
                      : s.currentPeriodEnd
                        ? `Renews ${formatDate(s.currentPeriodEnd)}`
                        : s.plan.priceMonthlyCents === 0
                          ? 'Free forever'
                          : ''}
                    {s.effectivePlanCode !== s.plan.code &&
                      ` · Currently limited to ${s.effectivePlanCode.toLowerCase()} features`}
                  </p>
                </div>
                {canManage && s.plan.code !== 'FREE' && !s.cancelAtPeriodEnd && (
                  <ConfirmDialog
                    trigger={
                      <Button variant="ghost" className="text-destructive hover:text-destructive">
                        Cancel subscription
                      </Button>
                    }
                    title="Cancel subscription?"
                    description={
                      s.hasPaymentMethod
                        ? 'You keep access until the end of the current billing period.'
                        : 'Your trial ends immediately and the organization returns to the Free plan.'
                    }
                    confirmLabel="Cancel subscription"
                    destructive
                    onConfirm={() => actions.cancel.mutateAsync()}
                  />
                )}
              </div>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Usage</CardTitle>
            <CardDescription>Against your plan limits</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {s ? (
              s.usage.map((u) => <UsageMeter key={u.metric} item={u} />)
            ) : (
              <Skeleton className="h-16" />
            )}
          </CardContent>
        </Card>
      </div>

      <div className="mt-10 mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h2 className="text-lg font-semibold">Plans</h2>
        <Tabs value={interval} onValueChange={(v) => setInterval(v as BillingInterval)}>
          <TabsList>
            <TabsTrigger value="MONTH">Monthly</TabsTrigger>
            <TabsTrigger value="YEAR" disabled>
              Yearly{' '}
              <Badge variant="success" className="ml-1">
                2 months free
              </Badge>
            </TabsTrigger>
          </TabsList>
        </Tabs>
      </div>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {(plans.data ?? []).map((plan) => {
          const price = interval === 'YEAR' ? plan.priceYearlyCents / 12 : plan.priceMonthlyCents;
          const highlighted = plan.code === 'PROFESSIONAL';
          return (
            <Card
              key={plan.code}
              className={cn(
                'relative',
                highlighted && 'border-primary shadow-md ring-1 ring-primary/30',
                plan.code === current && 'bg-accent/30',
              )}
            >
              {highlighted && <Badge className="absolute -top-2.5 left-5">Most popular</Badge>}
              <CardHeader>
                <CardTitle className="flex items-center justify-between">
                  {plan.name}
                  {plan.code === current && <Badge variant="outline">Current</Badge>}
                </CardTitle>
                <CardDescription className="min-h-10">{plan.description}</CardDescription>
              </CardHeader>
              <CardContent className="flex-1 space-y-4">
                <div>
                  <span className="text-3xl font-semibold tracking-tight">
                    {formatCurrency(Math.round(price), plan.currency)}
                  </span>
                  <span className="text-sm text-muted-foreground"> / month</span>
                  {interval === 'YEAR' && plan.priceYearlyCents > 0 && (
                    <div className="text-xs text-muted-foreground">
                      Billed {formatCurrency(plan.priceYearlyCents, plan.currency)} yearly
                    </div>
                  )}
                </div>
                <ul className="space-y-2 text-sm">
                  {planBullets(plan).map((b) => (
                    <li key={b} className="flex gap-2">
                      <Check className="mt-0.5 size-4 shrink-0 text-success" />
                      {b}
                    </li>
                  ))}
                </ul>
              </CardContent>
              <CardFooter>{planAction(plan)}</CardFooter>
            </Card>
          );
        })}
      </div>

      <h2 className="mt-10 mb-4 text-lg font-semibold">Billing history</h2>
      {payments.error ? (
        <ErrorState error={payments.error} onRetry={() => void payments.refetch()} />
      ) : payments.data && payments.data.items.length === 0 ? (
        <EmptyState
          icon={Receipt}
          title="No invoices yet"
          description="Invoices appear here once a paid subscription is billed."
        />
      ) : (
        <Card className="gap-0 overflow-hidden py-0">
          <Table aria-label="Billing history">
            <TableHeader>
              <TableRow>
                <TableHead>Date</TableHead>
                <TableHead>Description</TableHead>
                <TableHead>Amount</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Invoice</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {(payments.data?.items ?? []).map((p) => (
                <TableRow key={p.id}>
                  <TableCell>{formatDate(p.paidAt ?? p.createdAt)}</TableCell>
                  <TableCell className="text-muted-foreground">{p.description ?? '—'}</TableCell>
                  <TableCell className="tabular-nums">
                    {formatCurrency(p.amountCents, p.currency)}
                  </TableCell>
                  <TableCell>
                    <Badge
                      variant={
                        p.status === 'SUCCEEDED'
                          ? 'success'
                          : p.status === 'FAILED'
                            ? 'destructive'
                            : 'secondary'
                      }
                    >
                      {p.status.toLowerCase()}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-right">
                    {p.invoiceUrl ? (
                      <a
                        href={p.invoiceUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-sm font-medium text-primary hover:underline"
                      >
                        View
                      </a>
                    ) : (
                      '—'
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          {payments.data && payments.data.meta.total > 0 && (
            <Pagination meta={payments.data.meta} onPageChange={setPage} />
          )}
        </Card>
      )}
    </>
  );
}
