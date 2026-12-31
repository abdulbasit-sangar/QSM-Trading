export interface Admin {
  id: string;
  adminName: string;
  role: "SUPER_ADMIN";
  lastLoginAt: string | null;
}
