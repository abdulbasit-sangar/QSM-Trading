import { ApiError, api, resetCsrfToken } from "@/lib/api";
import type { Admin } from "../types/auth.types";

interface AdminResponse {
  data: { admin: Admin };
}

export const authService = {
  async login(adminName: string, password: string): Promise<Admin> {
    const response = await api.post<AdminResponse>("/auth/login", { adminName, password });
    resetCsrfToken();
    return response.data.data.admin;
  },

  /** Returns the signed-in admin, or null when there is no valid session. */
  async me(): Promise<Admin | null> {
    try {
      const response = await api.get<AdminResponse>("/auth/me");
      return response.data.data.admin;
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) return null;
      throw error;
    }
  },

  async logout(): Promise<void> {
    try {
      await api.post("/auth/logout");
    } finally {
      resetCsrfToken();
    }
  },

  async changePassword(currentPassword: string, newPassword: string): Promise<void> {
    try {
      await api.post("/auth/change-password", { currentPassword, newPassword });
    } finally {
      resetCsrfToken();
    }
  },
};
