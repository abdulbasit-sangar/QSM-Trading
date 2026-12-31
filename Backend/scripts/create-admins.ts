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
      throw new Error(`Admin ${index + 1} name is invalid: ${adminName.error.issues[0]?.message}`);
    }
    const password = passwordSchema.safeParse(input.password);
    if (!password.success) {
      throw new Error(
        `Admin ${index + 1} password does not meet the password policy: ${password.error.issues[0]?.message}`,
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

export interface PromptFunctions {
  askVisible: (question: string) => Promise<string>;
  askHidden: (question: string) => Promise<string>;
  print: (message: string) => void;
}

/**
 * Collects the two initial administrators interactively.
 *
 * Production rule: administrator passwords are typed in the terminal only.
 * They are never read from .env, never written to disk, and never logged.
 */
export async function promptForInitialAdmins(
  prompts: PromptFunctions,
): Promise<[InitialAdminInput, InitialAdminInput]> {
  const admins: InitialAdminInput[] = [];

  for (const position of [1, 2] as const) {
    let adminName = "";
    while (!adminName) {
      const answer = (await prompts.askVisible(`Admin ${position} name: `)).trim();
      const parsed = adminNameSchema.safeParse(answer);
      if (!parsed.success) {
        prompts.print(`  ${parsed.error.issues[0]?.message ?? "Invalid admin name."} Try again.`);
        continue;
      }
      if (admins.some((admin) => normalizeAdminName(admin.adminName) === normalizeAdminName(parsed.data))) {
        prompts.print("  The two administrators must have different names. Try again.");
        continue;
      }
      adminName = parsed.data;
    }

    let password = "";
    while (!password) {
      const first = await prompts.askHidden(`Admin ${position} password (typing is hidden): `);
      const parsed = passwordSchema.safeParse(first);
      if (!parsed.success) {
        prompts.print(
          `  ${parsed.error.issues[0]?.message ?? "Password does not meet the policy."} Try again.`,
        );
        continue;
      }
      const confirmation = await prompts.askHidden(`Confirm Admin ${position} password: `);
      if (confirmation !== first) {
        prompts.print("  Passwords do not match. Try again.");
        continue;
      }
      password = first;
    }

    admins.push({ adminName, password });
  }

  return [admins[0] as InitialAdminInput, admins[1] as InitialAdminInput];
}

function readLineFromTerminal(question: string, hidden: boolean): Promise<string> {
  return new Promise((resolve, reject) => {
    const stdin = process.stdin;
    const stdout = process.stdout;
    let value = "";

    // Raw mode first, prompt second: the terminal must never echo a
    // password character, not even for a split second.
    stdin.setRawMode(true);
    stdin.resume();
    stdin.setEncoding("utf8");
    stdout.write(question);

    const cleanup = (): void => {
      stdin.removeListener("data", onData);
      stdin.setRawMode(false);
      stdin.pause();
      stdout.write("\n");
    };

    const onData = (chunk: string): void => {
      for (const char of chunk) {
        if (char === "\r" || char === "\n") {
          cleanup();
          resolve(value);
          return;
        }
        if (char === "\u0003") {
          cleanup();
          reject(new Error("Administrator setup cancelled."));
          return;
        }
        if (char === "\u007f" || char === "\b") {
          if (value.length > 0) {
            value = value.slice(0, -1);
            stdout.write("\b \b");
          }
          continue;
        }
        if (char >= " ") {
          value += char;
          stdout.write(hidden ? "*" : char);
        }
      }
    };

    stdin.on("data", onData);
  });
}

async function main(): Promise<void> {
  if (!process.stdin.isTTY || !process.stdout.isTTY) {
    throw new Error(
      "Run this script in an interactive terminal. Administrator passwords are prompted for, never read from .env or arguments.",
    );
  }

  console.log("QSM Trading initial administrator setup");
  console.log(
    "Passwords are typed here only - they are hashed into the database and never stored in .env.\n",
  );
  const inputs = await promptForInitialAdmins({
    askVisible: (question) => readLineFromTerminal(question, false),
    askHidden: (question) => readLineFromTerminal(question, true),
    print: (message) => console.log(message),
  });

  await connectDatabase();
  try {
    await Promise.all([Admin.createIndexes(), AuditLog.createIndexes()]);
    const result = await provisionInitialAdmins(inputs);
    logger.info(
      { created: result.created, alreadyExisted: result.alreadyExisted },
      "Initial administrator provisioning complete.",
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
