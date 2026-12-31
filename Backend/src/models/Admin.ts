import { Schema, Types, model, type InferSchemaType, type Model } from "mongoose";
import { ADMIN_ROLE } from "../constants/auth.js";

const adminSchema = new Schema(
  {
    adminName: { type: String, required: true, trim: true, minlength: 3, maxlength: 40 },
    normalizedAdminName: {
      type: String,
      required: true,
      unique: true,
      index: true,
      trim: true,
      lowercase: true,
      maxlength: 40,
    },
    passwordHash: { type: String, required: true, select: false },
    role: { type: String, required: true, enum: [ADMIN_ROLE], default: ADMIN_ROLE },
    isActive: { type: Boolean, required: true, default: true },
    failedLoginAttempts: { type: Number, required: true, default: 0, min: 0 },
    lockedUntil: { type: Date, default: null },
    lastLoginAt: { type: Date, default: null },
    lastLoginIp: { type: String, default: null, maxlength: 64 },
    passwordChangedAt: { type: Date, default: null },
  },
  { timestamps: true, strict: true },
);

export type AdminDocument = InferSchemaType<typeof adminSchema> & { _id: Types.ObjectId };
export const Admin: Model<AdminDocument> =
  (globalThis as { __qsmAdminModel?: Model<AdminDocument> }).__qsmAdminModel ??
  model<AdminDocument>("Admin", adminSchema);
(globalThis as { __qsmAdminModel?: Model<AdminDocument> }).__qsmAdminModel = Admin;

export function normalizeAdminName(adminName: string): string {
  return adminName.trim().replace(/\s+/g, " ").toLowerCase();
}
