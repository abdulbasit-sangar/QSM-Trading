import type { ADMIN_ROLE } from "../../constants/auth.js";

export interface PublicAdmin {
  id: string;
  adminName: string;
  role: typeof ADMIN_ROLE;
  lastLoginAt: string | null;
}

export interface RequestContext {
  requestId: string;
  ipAddress: string | null;
  userAgent: string | null;
}
