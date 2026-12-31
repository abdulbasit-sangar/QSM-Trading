import { useQuery } from "@tanstack/react-query";
import { authService } from "../services/authService";

export const AUTH_QUERY_KEY = ["auth", "me"] as const;

/**
 * Server authentication state. The backend session cookie is the source of
 * truth; this only mirrors /auth/me for routing and display.
 */
export function useAuth() {
  return useQuery({
    queryKey: AUTH_QUERY_KEY,
    queryFn: authService.me,
    retry: false,
    staleTime: 60_000,
  });
}
