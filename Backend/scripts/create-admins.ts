import bcrypt from "bcryptjs";
import { pathToFileURL } from "node:url";
import { env } from "../src/config/env.js";
import { logger } from "../src/config/logger.js";
import { ADMIN_ROLE } from "../src/constants/auth.js";
import { connectDatabase, disconnectDatabase } from "../src/database/connection.js";
import { Admin, normalizeAdminName } from "../src/models/Admin.js";
import { AuditLog } from "../src/models/AuditLog.js";
import { adminNameSchema, passwordSchema } from "../src/modules/auth/auth.validation.js";

export interface InitialAdminInput {
  adminName: string;
  password: string;
}

export interface ProvisionResult {
  created: string[];
  alreadyExisted: string[];
}

/**
 * Creates exactly the two initial SUPER_ADMIN accounts.
 *
 * Safe to rerun: existing accounts with the same admin names are left
 * untouched (credentials are never silently overwritten), duplicates are
 * prevented by the unique normalizedAdminName index, and provisioning is
 * refused once two administrators already exist under different names.
 */
export async function provisionInitialAdmins(
  inputs: [InitialAdminInput, InitialAdminInput],
): Promise<ProvisionResult> {
  const parsed = inputs.map((input, index) => {
    const adminName = adminNameSchema.safeParse(input.adminName);
    if (!adminName.success) {
      throw new Error(`ADMIN_${index + 1}_NAME is invalid: ${adminName.error.issues[0]?.message}`);
    }
    const password = passwordSchema.safeParse(input.password);
    if (!password.success) {
      throw new Error(
        `ADMIN_${index + 1}_PASSWORD does not meet the password policy: ${password.error.issues[0]?.message}`,
      );
    }
    return {
      adminName: adminName.data,
      normalizedAdminName: normalizeAdminName(adminName.data),
      password: password.data,
    };
  });

  const [firstAdmin, secondAdmin] = parsed;
  if (!firstAdmin || !secondAdmin) {
    throw new Error("Exactly two initial administrators are required.");
  }
  if (firstAdmin.normalizedAdminName === secondAdmin.normalizedAdminName) {
    throw new Error("The two initial administrators must have different admin names.");
  }

  const existingCount = await Admin.countDocuments();
  const existing = await Admin.find({
    normalizedAdminName: { $in: parsed.map((entry) => entry.normalizedAdminName) },
  })
    .select("adminName normalizedAdminName")
    .lean();
  const existingNames = new Set(existing.map((admin) => admin.normalizedAdminName));

  if (existingCount > 2 || (existingCount === 2 && existingNames.size < 2)) {
    throw new Error(
      "Initial administrator setup is already complete. Refusing to create additional administrators.",
    );
  }
  if (existingCount > existingNames.size) {
    throw new Error(
      "An administrator already exists under a different name. Refusing to continue initial setup.",
    );
  }

  const created: string[] = [];
  const alreadyExisted: string[] = [];

  for (const entry of parsed) {
    if (existingNames.has(entry.normalizedAdminName)) {
      alreadyExisted.push(entry.adminName);
      continue;
    }

    const passwordHash = await bcrypt.hash(entry.password, env.BCRYPT_ROUNDS);
    try {
      const admin = await Admin.create({
        adminName: entry.adminName,
        normalizedAdminName: entry.normalizedAdminName,
        passwordHash,
        role: ADMIN_ROLE,
        isActive: true,
        passwordChangedAt: new Date(),
      });
      created.push(entry.adminName);
      await AuditLog.create({
        admin: admin._id,
        event: "ADMIN_PROVISIONED",
        requestId: null,
        ipAddress: null,
        metadata: { source: "create-admins script" },
      });
    } catch (error) {
      const isDuplicate =
        typeof error === "object" &&
        error !== null &&
        "code" in error &&
        (error as { code?: unknown }).code === 11000;
      if (!isDuplicate) throw error;
      alreadyExisted.push(entry.adminName);
    }
  }

  const verifiedCount = await Admin.countDocuments({
    normalizedAdminName: { $in: parsed.map((entry) => entry.normalizedAdminName) },
    role: ADMIN_ROLE,
    isActive: true,
  });
  if (verifiedCount !== 2) {
    throw new Error("Initial administrator verification failed: expected exactly two active admins.");
  }

  return { created, alreadyExisted };
}

async function main(): Promise<void> {
  const inputs: [InitialAdminInput, InitialAdminInput] = [
    {
      adminName: process.env.ADMIN_1_NAME ?? "",
      password: process.env.ADMIN_1_PASSWORD ?? "",
    },
    {
      adminName: process.env.ADMIN_2_NAME ?? "",
      password: process.env.ADMIN_2_PASSWORD ?? "",
    },
  ];

  if (inputs.some((input) => !input.adminName || !input.password)) {
    throw new Error(
      "Set ADMIN_1_NAME, ADMIN_1_PASSWORD, ADMIN_2_NAME and ADMIN_2_PASSWORD in Backend/.env before running this script.",
    );
  }

  await connectDatabase();
  try {
    await Promise.all([Admin.createIndexes(), AuditLog.createIndexes()]);
    const result = await provisionInitialAdmins(inputs);
    logger.info(
      { created: result.created, alreadyExisted: result.alreadyExisted },
      "Initial administrator provisioning complete. Remove the ADMIN_* values from Backend/.env now.",
    );
  } finally {
    await disconnectDatabase();
  }
}

const isDirectRun =
  process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isDirectRun) {
  main().catch((error: unknown) => {
    logger.error(
      { err: error instanceof Error ? error.message : "Unknown error" },
      "Initial administrator provisioning failed",
    );
    process.exit(1);
  });
}
