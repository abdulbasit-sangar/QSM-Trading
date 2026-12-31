import bcrypt from "bcryptjs";
import { env } from "../../config/env.js";
import { logger } from "../../config/logger.js";
import { ADMIN_ROLE } from "../../constants/auth.js";
import { Admin, normalizeAdminName } from "../../models/Admin.js";
import { AuditLog, type AuditEvent } from "../../models/AuditLog.js";
import { Session } from "../../models/Session.js";
import { AppError } from "../../utils/AppError.js";
import { createSessionToken, hashSessionToken } from "../../utils/sessionToken.js";
import type { PublicAdmin, RequestContext } from "./auth.types.js";
import type { ChangePasswordInput, LoginInput } from "./auth.validation.js";

// A real bcrypt hash of a random value. Comparing against it when the admin
// does not exist keeps login timing similar and avoids name enumeration.
const DUMMY_PASSWORD_HASH = "$2b$12$C6UzMDM.H6dfI/f/IKcEeO7ZDyQvQvQvQvQvQvQvQvQvQvQvQvQvQ";

const invalidCredentials = () =>
  new AppError(401, "INVALID_CREDENTIALS", "Invalid admin name or password");

async function audit(
  event: AuditEvent,
  adminId: string | null,
  context: RequestContext,
  metadata: Record<string, unknown> = {},
): Promise<void> {
  try {
    await AuditLog.create({
      admin: adminId,
      event,
      requestId: context.requestId,
      ipAddress: context.ipAddress,
      metadata,
    });
  } catch (error) {
    logger.error({ err: error, event }, "Failed to write audit log");
  }
}

function toPublicAdmin(admin: {
  _id: unknown;
  adminName: string;
  lastLoginAt?: Date | null;
}): PublicAdmin {
  return {
    id: String(admin._id),
    adminName: admin.adminName,
    role: ADMIN_ROLE,
    lastLoginAt: admin.lastLoginAt ? new Date(admin.lastLoginAt).toISOString() : null,
  };
}

async function registerFailedAttempt(adminId: string, context: RequestContext): Promise<void> {
  const now = new Date();
  // Atomic increment; the lock check below is a second conditional update so
  // concurrent attempts cannot slip past the lockout threshold.
  const updated = await Admin.findOneAndUpdate(
    {
      _id: adminId,
      $or: [{ lockedUntil: null }, { lockedUntil: { $lte: now } }],
    },
    { $inc: { failedLoginAttempts: 1 } },
    { returnDocument: 'after' },
  ).lean();

  if (!updated || updated.failedLoginAttempts < env.LOGIN_MAX_ATTEMPTS) return;

  const lockedUntil = new Date(now.getTime() + env.LOGIN_LOCK_MINUTES * 60_000);
  const locked = await Admin.findOneAndUpdate(
    {
      _id: adminId,
      failedLoginAttempts: { $gte: env.LOGIN_MAX_ATTEMPTS },
      $or: [{ lockedUntil: null }, { lockedUntil: { $lte: now } }],
    },
    { $set: { lockedUntil, failedLoginAttempts: 0 } },
    { returnDocument: 'after' },
  ).lean();

  if (locked) {
    await audit("ACCOUNT_LOCKED", adminId, context, {
      lockMinutes: env.LOGIN_LOCK_MINUTES,
    });
  }
}

export async function loginAdmin(
  input: LoginInput,
  context: RequestContext,
): Promise<{ admin: PublicAdmin; sessionToken: string; expiresAt: Date }> {
  const normalizedAdminName = normalizeAdminName(input.adminName);
  const admin = await Admin.findOne({ normalizedAdminName }).select("+passwordHash").lean();

  const passwordMatches = await bcrypt.compare(
    input.password,
    admin?.passwordHash ?? DUMMY_PASSWORD_HASH,
  );

  const now = new Date();
  const isLocked = Boolean(admin?.lockedUntil && new Date(admin.lockedUntil) > now);

  if (!admin || !admin.isActive || isLocked || !passwordMatches) {
    if (admin && admin.isActive && !isLocked && !passwordMatches) {
      await registerFailedAttempt(String(admin._id), context);
    }
    await audit("LOGIN_FAILED", admin ? String(admin._id) : null, context, {
      reason: !admin
        ? "unknown_admin"
        : !admin.isActive
          ? "inactive_admin"
          : isLocked
            ? "account_locked"
            : "invalid_password",
    });
    throw invalidCredentials();
  }

  const sessionToken = createSessionToken();
  const expiresAt = new Date(now.getTime() + env.SESSION_TTL_HOURS * 60 * 60_000);

  await Session.create({
    admin: admin._id,
    tokenHash: hashSessionToken(sessionToken),
    expiresAt,
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
    lastSeenAt: now,
  });

  const updatedAdmin = await Admin.findByIdAndUpdate(
    admin._id,
    {
      $set: {
        failedLoginAttempts: 0,
        lockedUntil: null,
        lastLoginAt: now,
        lastLoginIp: context.ipAddress,
      },
    },
    { returnDocument: 'after' },
  ).lean();

  await audit("LOGIN_SUCCESS", String(admin._id), context);

  return {
    admin: toPublicAdmin(updatedAdmin ?? admin),
    sessionToken,
    expiresAt,
  };
}

export async function getAdminBySessionToken(
  sessionToken: string,
): Promise<{ admin: PublicAdmin; sessionId: string } | null> {
  if (!sessionToken) return null;

  const session = await Session.findOne({ tokenHash: hashSessionToken(sessionToken) })
    .select("+tokenHash")
    .lean();

  if (!session || session.revokedAt || new Date(session.expiresAt) <= new Date()) {
    return null;
  }

  const admin = await Admin.findById(session.admin).lean();
  if (!admin || !admin.isActive) return null;

  return { admin: toPublicAdmin(admin), sessionId: String(session._id) };
}

export async function logoutAdmin(
  sessionId: string,
  adminId: string,
  context: RequestContext,
): Promise<void> {
  await Session.updateOne(
    { _id: sessionId, revokedAt: null },
    { $set: { revokedAt: new Date() } },
  );
  await audit("LOGOUT", adminId, context);
}

export async function changeAdminPassword(
  adminId: string,
  input: ChangePasswordInput,
  context: RequestContext,
): Promise<void> {
  const admin = await Admin.findById(adminId).select("+passwordHash").lean();
  if (!admin || !admin.isActive) {
    throw new AppError(401, "UNAUTHENTICATED", "Authentication required");
  }

  const currentMatches = await bcrypt.compare(input.currentPassword, admin.passwordHash);
  if (!currentMatches) {
    throw new AppError(400, "INVALID_CURRENT_PASSWORD", "Current password is incorrect");
  }

  const passwordHash = await bcrypt.hash(input.newPassword, env.BCRYPT_ROUNDS);

  await Admin.updateOne(
    { _id: adminId },
    {
      $set: {
        passwordHash,
        passwordChangedAt: new Date(),
        failedLoginAttempts: 0,
        lockedUntil: null,
      },
    },
  );

  // Every existing session is revoked, including the current one, so the
  // admin signs in again with the new password.
  await Session.updateMany(
    { admin: adminId, revokedAt: null },
    { $set: { revokedAt: new Date() } },
  );

  await audit("PASSWORD_CHANGED", adminId, context);
}
