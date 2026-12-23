import { isRouteErrorResponse, Link, useRouteError } from 'react-router-dom';
import { Button } from '@/components/ui/button';

export default function RouteErrorPage() {
  const error = useRouteError();
  const detail = isRouteErrorResponse(error)
    ? `${error.status} ${error.statusText}`
    : error instanceof Error
      ? error.message
      : 'An unexpected error interrupted this page.';

  return (
    <main className="mx-auto flex min-h-svh max-w-xl flex-col items-center justify-center gap-4 px-6 text-center">
      <h1 className="workspace-title">Something went wrong</h1>
      <p className="text-sm text-muted-foreground">{detail}</p>
      <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
        <Button type="button" onClick={() => window.location.reload()}>
          Reload CampusHR
        </Button>
        <Button variant="outline" asChild>
          <Link to="/dashboard">Return to Workspace</Link>
        </Button>
      </div>
    </main>
  );
}
