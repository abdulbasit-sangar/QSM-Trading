import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import { AlertCircle, Eye, EyeOff, Loader2, Lock, ShieldCheck, User } from "lucide-react";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { Navigate, useLocation, useNavigate } from "react-router-dom";
import { Logo } from "@/components/shared/Logo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ApiError } from "@/lib/api";
import { AUTH_QUERY_KEY, useAuth } from "../hooks/useAuth";
import { loginSchema, type LoginFormValues } from "../schemas/auth.schemas";
import { authService } from "../services/authService";

export function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();
  const { data: admin, isPending: checkingSession } = useAuth();
  const [showPassword, setShowPassword] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { adminName: "", password: "" },
  });

  const from = (location.state as { from?: string } | null)?.from;

  useEffect(() => {
    document.title = "Sign in · QSM Trading";
  }, []);

  if (!checkingSession && admin) {
    return <Navigate to="/admin/dashboard" replace />;
  }

  async function onSubmit(values: LoginFormValues) {
    setServerError(null);
    try {
      const signedInAdmin = await authService.login(values.adminName, values.password);
      queryClient.setQueryData(AUTH_QUERY_KEY, signedInAdmin);
      const destination =
        from && from.startsWith("/admin") ? from : "/admin/dashboard";
      navigate(destination, { replace: true });
    } catch (error) {
      setServerError(
        error instanceof ApiError
          ? error.message
          : "Sign in failed. Please try again.",
      );
    }
  }

  return (
    <main className="grid min-h-screen bg-pale lg:grid-cols-[1.05fr_1fr]">
      <section className="relative hidden overflow-hidden bg-forest lg:flex lg:flex-col lg:justify-between lg:p-12">
        <Logo variant="light" />
        <div className="max-w-md">
          <h1 className="text-4xl font-bold leading-tight tracking-tight text-white">
            Inventory, purchasing, sales and accounts — in one place.
          </h1>
          <p className="mt-4 text-base leading-relaxed text-mint/85">
            QSM Trading keeps yard and warehouse stock, shipping costs, customer
            balances and profit reporting organized for your business.
          </p>
          <div className="mt-8 flex items-center gap-2 text-sm text-mint/85">
            <ShieldCheck className="h-4 w-4 text-primary" aria-hidden="true" />
            Administrator access only
          </div>
        </div>
        <p className="text-xs text-mint/60">QSM Trading Inventory &amp; Accounting System</p>
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-32 -top-32 h-96 w-96 rounded-full bg-primary/20 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-40 -left-24 h-96 w-96 rounded-full bg-mint/10 blur-3xl"
        />
      </section>

      <section className="flex items-center justify-center px-4 py-10 sm:px-8">
        <div className="w-full max-w-md">
          <div className="mb-8 lg:hidden">
            <Logo />
          </div>

          <div className="rounded-card border border-line bg-surface p-6 shadow-card sm:p-8">
            <h2 className="text-2xl font-bold tracking-tight text-forest">Welcome back</h2>
            <p className="mt-2 text-sm text-secondary">
              Sign in with your administrator name and password.
            </p>

            {serverError && (
              <div
                role="alert"
                className="mt-5 flex items-start gap-2.5 rounded-control border border-danger/25 bg-danger/5 px-3.5 py-3 text-sm text-danger"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{serverError}</span>
              </div>
            )}

            <form className="mt-6 space-y-5" onSubmit={handleSubmit(onSubmit)} noValidate>
              <div className="space-y-2">
                <Label htmlFor="adminName">
                  Admin Name <span className="text-danger">*</span>
                </Label>
                <div className="relative">
                  <User
                    className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-secondary"
                    aria-hidden="true"
                  />
                  <Input
                    id="adminName"
                    autoComplete="username"
                    placeholder="Enter your admin name"
                    className="pl-10"
                    aria-invalid={Boolean(errors.adminName)}
                    aria-describedby={errors.adminName ? "adminName-error" : undefined}
                    {...register("adminName")}
                  />
                </div>
                {errors.adminName && (
                  <p id="adminName-error" className="text-sm text-danger">
                    {errors.adminName.message}
                  </p>
                )}
              </div>

              <div className="space-y-2">
                <Label htmlFor="password">
                  Password <span className="text-danger">*</span>
                </Label>
                <div className="relative">
                  <Lock
                    className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-secondary"
                    aria-hidden="true"
                  />
                  <Input
                    id="password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="current-password"
                    placeholder="Enter your password"
                    className="pl-10 pr-11"
                    aria-invalid={Boolean(errors.password)}
                    aria-describedby={errors.password ? "password-error" : undefined}
                    {...register("password")}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((value) => !value)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    className="absolute right-2 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-md text-secondary transition-colors hover:bg-mint/70 hover:text-forest focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <Eye className="h-4 w-4" aria-hidden="true" />
                    )}
                  </button>
                </div>
                {errors.password && (
                  <p id="password-error" className="text-sm text-danger">
                    {errors.password.message}
                  </p>
                )}
              </div>

              <Button type="submit" size="lg" className="w-full" disabled={isSubmitting}>
                {isSubmitting ? (
                  <>
                    <Loader2 className="animate-spin" aria-hidden="true" />
                    Signing in…
                  </>
                ) : (
                  "Sign In"
                )}
              </Button>
            </form>
          </div>

          <p className="mt-6 text-center text-xs text-secondary">
            Access is restricted to authorized QSM Trading administrators.
          </p>
        </div>
      </section>
    </main>
  );
}
