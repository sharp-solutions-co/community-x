export interface SeedCliOptions {
  reset: boolean;
  demo: boolean;
  isProduction: boolean;
}

export function resolveSeedOptions(
  argv: string[],
  env: Record<string, string | undefined> = process.env
): SeedCliOptions {
  const isProduction = env.NODE_ENV === "production";
  const reset = argv.includes("--reset");

  if (reset && isProduction) {
    throw new Error("Refusing to run seed --reset in production.");
  }

  const demo = isProduction
    ? env.SEED_DEMO === "true"
    : env.SEED_DEMO !== "false";

  return { reset, demo, isProduction };
}
