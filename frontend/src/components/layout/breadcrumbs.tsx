import { ChevronRight } from 'lucide-react';
import { Link, useMatches } from 'react-router';

export interface RouteHandle {
  crumb?: string;
}

/** Builds breadcrumbs from `handle.crumb` on matched routes. */
export function Breadcrumbs() {
  const matches = useMatches();
  const byPath = new Map<string, string>();
  for (const m of matches) {
    const crumb = (m.handle as RouteHandle | undefined)?.crumb;
    // Layout and index routes can share a pathname; the deepest (most specific) label wins.
    if (crumb) byPath.set(m.pathname.replace(/\/$/, '') || '/', crumb);
  }
  const crumbs = [...byPath].map(([to, label]) => ({ to, label }));
  if (crumbs.length === 0) return null;
  return (
    <nav aria-label="Breadcrumb" className="min-w-0">
      <ol className="flex items-center gap-1.5 text-sm text-muted-foreground">
        {crumbs.map((c, i) => {
          const last = i === crumbs.length - 1;
          return (
            <li key={c.to} className="flex min-w-0 items-center gap-1.5">
              {i > 0 && <ChevronRight className="size-3.5 shrink-0" aria-hidden />}
              {last ? (
                <span aria-current="page" className="truncate font-medium text-foreground">
                  {c.label}
                </span>
              ) : (
                <Link to={c.to} className="truncate hover:text-foreground">
                  {c.label}
                </Link>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
