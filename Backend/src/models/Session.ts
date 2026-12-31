import { Schema, model, type InferSchemaType, type Model } from "mongoose";

const sessionSchema = new Schema(
  {
    admin: { type: Schema.Types.ObjectId, ref: "Admin", required: true, index: true },
    tokenHash: { type: String, required: true, unique: true, index: true, select: false },
    expiresAt: { type: Date, required: true, index: { expireAfterSeconds: 0 } },
    revokedAt: { type: Date, default: null },
    ipAddress: { type: String, default: null, maxlength: 64 },
    userAgent: { type: String, default: null, maxlength: 512 },
    lastSeenAt: { type: Date, default: Date.now },
  },
  { timestamps: true, strict: true },
);

export type SessionDocument = InferSchemaType<typeof sessionSchema>;
export const Session: Model<SessionDocument> =
  (globalThis as { __qsmSessionModel?: Model<SessionDocument> }).__qsmSessionModel ??
  model<SessionDocument>("Session", sessionSchema);
(globalThis as { __qsmSessionModel?: Model<SessionDocument> }).__qsmSessionModel = Session;
