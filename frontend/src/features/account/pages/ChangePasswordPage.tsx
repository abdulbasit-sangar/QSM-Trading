import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import { AlertCircle, Loader2 } from "lucide-react";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { AUTH_QUERY_KEY } from "@/features/auth/hooks/useAuth";
import {
  changePasswordSchema,
  type ChangePasswordFormValues,
} from "@/features/auth/schemas/auth.schemas";
import { authService } from "@/features/auth/services/authService";
import { ApiError } from "@/lib/api";

export function ChangePasswordPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ChangePasswordFormValues>({
    resolver: zodResolver(changePasswordSchema),
    defaultValues: { currentPassword: "", newPassword: "", confirmPassword: "" },
  });

  useEffect(() => {
    document.title = "Change Password · QSM Trading";
  }, []);

  async function onSubmit(values: ChangePasswordFormValues) {
    setServerError(null);
    try {
      await authService.changePassword(values.currentPassword, values.newPassword);
      queryClient.setQueryData(AUTH_QUERY_KEY, null);
      toast.success("Password changed. Please sign in with your new password.");
      navigate("/login", { replace: true });
    } catch (error) {
      setServerError(
        error instanceof ApiError ? error.message : "Password change failed. Please try again.",
      );
    }
  }

  const fields = [
    {
      name: "currentPassword" as const,
      label: "Current Password",
      autoComplete: "current-password",
    },
    { name: "newPassword" as const, label: "New Password", autoComplete: "new-password" },
    {
      name: "confirmPassword" as const,
      label: "Confirm New Password",
      autoComplete: "new-password",
    },
  ];

  return (
    <div className="mx-auto max-w-xl space-y-6">
      <div>
        <h2 className="text-2xl font-bold tracking-tight text-forest">Change Password</h2>
        <p className="mt-1 text-sm text-secondary">
          Use at least 12 characters with uppercase, lowercase, a number and a symbol.
          Changing your password signs you out everywhere.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Administrator password</CardTitle>
          <CardDescription>Your current password is required to confirm this change.</CardDescription>
        </CardHeader>
        <CardContent>
          {serverError && (
            <div
              role="alert"
              className="mb-5 flex items-start gap-2.5 rounded-control border border-danger/25 bg-danger/5 px-3.5 py-3 text-sm text-danger"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{serverError}</span>
            </div>
          )}

          <form className="space-y-5" onSubmit={handleSubmit(onSubmit)} noValidate>
            {fields.map((field) => (
              <div key={field.name} className="space-y-2">
                <Label htmlFor={field.name}>
                  {field.label} <span className="text-danger">*</span>
                </Label>
                <Input
                  id={field.name}
                  type="password"
                  autoComplete={field.autoComplete}
                  aria-invalid={Boolean(errors[field.name])}
                  aria-describedby={errors[field.name] ? `${field.name}-error` : undefined}
                  {...register(field.name)}
                />
                {errors[field.name] && (
                  <p id={`${field.name}-error`} className="text-sm text-danger">
                    {errors[field.name]?.message}
                  </p>
                )}
              </div>
            ))}

            <Button type="submit" className="w-full sm:w-auto" disabled={isSubmitting}>
              {isSubmitting ? (
                <>
                  <Loader2 className="animate-spin" aria-hidden="true" />
                  Changing password…
                </>
              ) : (
                "Change Password"
              )}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
