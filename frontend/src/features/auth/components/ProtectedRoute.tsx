import { Loader2, ServerCrash } from "lucide-react";
import { Navigate, Outlet, useLocation } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { useAuth } from "../hooks/useAuth";

export function ProtectedRoute() {
  const location = useLocation();
  const { data: admin, isPending, isError, refetch } = useAuth();

  if (isPending) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-pale">
        <div className="flex items-center gap-3 text-secondary" role="status">
          <Loader2 className="h-5 w-5 animate-spin text-primary" aria-hidden="true" />
          <span className="text-sm font-medium">Checking your session…</span>
        </div>
      </div>
    );
  }

  if (isError) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-pale px-4">
        <div className="w-full max-w-sm rounded-card border border-line bg-surface p-8 text-center shadow-card">
          <ServerCrash className="mx-auto h-8 w-8 text-danger" aria-hidden="true" />
          <h1 className="mt-4 text-lg font-semibold text-forest">Cannot reach the server</h1>
          <p className="mt-2 text-sm text-secondary">
            Your session could not be verified. Check your connection and try again.
          </p>
          <Button className="mt-6 w-full" onClick={() => void refetch()}>
            Try again
          </Button>
        </div>
      </div>
    );
  }

  if (!admin) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }

  return <Outlet />;
}
