import { Link } from 'react-router';
import { Compass } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useDocumentTitle } from '@/hooks/use-document-title';

export default function NotFoundPage() {
  useDocumentTitle('Page not found');
  return (
    <div className="flex min-h-[60dvh] flex-col items-center justify-center gap-4 p-8 text-center">
      <div className="flex size-14 items-center justify-center rounded-full bg-accent text-accent-foreground">
        <Compass className="size-6" />
      </div>
      <div className="text-sm font-semibold text-primary">404</div>
      <h1 className="text-2xl font-semibold tracking-tight">We couldn't find that page</h1>
      <p className="max-w-sm text-sm text-muted-foreground">
        The link may be broken, or the page may have moved.
      </p>
      <Button asChild>
        <Link to="/app">Back to dashboard</Link>
      </Button>
    </div>
  );
}
