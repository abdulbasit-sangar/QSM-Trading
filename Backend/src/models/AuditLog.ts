import { Schema, model, type InferSchemaType, type Model } from "mongoose";

export const AUDIT_EVENTS = [
  "LOGIN_SUCCESS",
  "LOGIN_FAILED",
  "LOGOUT",
  "PASSWORD_CHANGED",
  "ACCOUNT_LOCKED",
  "ADMIN_PROVISIONED",
  "VEHICLE_CREATED",
  "PURCHASE_CREATED",
  "PURCHASE_UPDATED",
  "SALE_CREATED",
  "SALE_CANCELLED",
  "PURCHASE_PAYMENT_CREATED",
  "SALE_PAYMENT_CREATED",
  "PAYMENT_REVERSED",
  "VEHICLE_STATUS_CHANGED",
] as const;

export type AuditEvent = (typeof AUDIT_EVENTS)[number];

const auditLogSchema = new Schema(
  {
    admin: { type: Schema.Types.ObjectId, ref: "Admin", default: null, index: true },
    event: { type: String, required: true, enum: AUDIT_EVENTS, index: true },
    requestId: { type: String, default: null, maxlength: 128 },
    ipAddress: { type: String, default: null, maxlength: 64 },
    metadata: { type: Schema.Types.Mixed, default: {} },
  },
  { timestamps: true, strict: true },
);

auditLogSchema.index({ createdAt: -1 });

export type AuditLogDocument = InferSchemaType<typeof auditLogSchema>;
export const AuditLog: Model<AuditLogDocument> =
  (globalThis as { __qsmAuditLogModel?: Model<AuditLogDocument> }).__qsmAuditLogModel ??
  model<AuditLogDocument>("AuditLog", auditLogSchema);
(globalThis as { __qsmAuditLogModel?: Model<AuditLogDocument> }).__qsmAuditLogModel = AuditLog;
