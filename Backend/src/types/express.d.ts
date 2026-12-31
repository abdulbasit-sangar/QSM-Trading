import type { ADMIN_ROLE } from "../constants/auth.js";

declare global {
  namespace Express {
    interface Request {
      requestId: string;
      admin?: {
        id: string;
        adminName: string;
        role: typeof ADMIN_ROLE;
      };
      sessionId?: string;
    }
  }
}

export {};
