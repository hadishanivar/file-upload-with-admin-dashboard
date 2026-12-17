export async function register() {
  if (process.env.NEXT_RUNTIME === "edge") return;
  if (process.env.NEXT_PHASE === "phase-production-build") return;

  const scheduler = globalThis as typeof globalThis & { __nikanRetentionTimer?: ReturnType<typeof setInterval> };
  if (scheduler.__nikanRetentionTimer) return;

  const { cleanupExpiredUploads } = await import("@/lib/retention");
  const run = () => cleanupExpiredUploads().catch((error) => console.warn("[retention] Cleanup failed:", error?.message ?? error));

  // Catch up after downtime, then re-check every six hours.
  run();
  scheduler.__nikanRetentionTimer = setInterval(run, 6 * 60 * 60 * 1000);
  scheduler.__nikanRetentionTimer.unref?.();
}
