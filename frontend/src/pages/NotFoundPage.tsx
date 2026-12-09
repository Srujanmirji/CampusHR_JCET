import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';

export default function NotFoundPage() {
  return (
    <main className="mx-auto flex min-h-svh max-w-xl flex-col items-center justify-center gap-4 px-6">
      <h1 className="workspace-title">Page not found</h1>
      <p className="text-center text-muted-foreground">
        This page doesn’t exist. Return to your workspace to continue.
      </p>
      <Button asChild>
        <Link to="/">Return to CampusHR</Link>
      </Button>
    </main>
  );
}
