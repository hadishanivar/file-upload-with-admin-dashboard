import { loadEnvConfig } from "@next/env";
import { ADMIN_ACCOUNT_ID, hashAdminPassword, MAX_PASSWORD_BYTES } from "@/lib/admin-password";
import { eq } from "drizzle-orm";

async function main() {
  loadEnvConfig(process.cwd());
  const checkOnly = process.argv.includes("--check");
  const password = process.env.ADMIN_PASSWORD;
  if (!checkOnly && (!password || Buffer.byteLength(password) > MAX_PASSWORD_BYTES)) {
    console.error("Set ADMIN_PASSWORD to a non-empty password (at most 1024 bytes) before running this command.");
    process.exitCode = 1;
    return;
  }

  const { db, pool } = await import("@/db");
  try {
    const { adminCredentials, adminSessions } = await import("@/db/schema");
    if (checkOnly) {
      const [admin] = await db.select({ id: adminCredentials.id }).from(adminCredentials)
        .where(eq(adminCredentials.id, ADMIN_ACCOUNT_ID)).limit(1);
      if (!admin) {
        console.log("No administrator password has been saved yet.");
        process.exitCode = 2;
      } else console.log("The single administrator account is configured.");
      return;
    }
    const verifier = await hashAdminPassword(password!);
    const keepExisting = process.argv.includes("--if-missing");
    const changed = await db.transaction(async (tx) => {
      const insert = tx.insert(adminCredentials).values({ id: ADMIN_ACCOUNT_ID, verifier });
      const saved = await (keepExisting
        ? insert.onConflictDoNothing({ target: adminCredentials.id })
        : insert.onConflictDoUpdate({ target: adminCredentials.id, set: { verifier } }))
        .returning({ id: adminCredentials.id });
      if (saved.length) await tx.delete(adminSessions);
      return saved.length > 0;
    });
    console.log(changed ? "Admin password verifier saved; existing admin sessions cleared." : "Existing admin configuration kept.");
  } finally {
    await pool.end();
  }
}

main().catch(() => {
  console.error("Admin setup failed. Check the database connection and apply the Drizzle schema first.");
  process.exitCode = 1;
});
