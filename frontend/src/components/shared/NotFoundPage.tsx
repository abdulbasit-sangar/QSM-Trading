import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";

export function NotFoundPage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-pale px-4">
      <div className="w-full max-w-sm rounded-card border border-line bg-surface p-8 text-center shadow-card">
        <p className="text-sm font-semibold uppercase tracking-wider text-primary">404</p>
        <h1 className="mt-2 text-xl font-bold text-forest">Page not found</h1>
        <p className="mt-2 text-sm text-secondary">
          The page you are looking for does not exist in QSM Trading.
        </p>
        <Button asChild className="mt-6 w-full">
          <Link to="/admin/dashboard">Go to Dashboard</Link>
        </Button>
      </div>
    </main>
  );
}
