import assert from "node:assert/strict";
import test from "node:test";
import { resolveSeedOptions } from "../seed-options";

test("resolveSeedOptions enables demo in non-production by default", () => {
  const opts = resolveSeedOptions([], { NODE_ENV: "development" });
  assert.deepEqual(opts, { reset: false, demo: true, isProduction: false });
});

test("resolveSeedOptions disables demo in production unless SEED_DEMO=true", () => {
  const prodDefault = resolveSeedOptions([], { NODE_ENV: "production" });
  assert.deepEqual(prodDefault, { reset: false, demo: false, isProduction: true });

  const prodOptOut = resolveSeedOptions([], {
    NODE_ENV: "development",
    SEED_DEMO: "false",
  });
  assert.deepEqual(prodOptOut, { reset: false, demo: false, isProduction: false });
});

test("resolveSeedOptions detects --reset flag and refuses in production", () => {
  const devReset = resolveSeedOptions(["--reset"], { NODE_ENV: "development" });
  assert.equal(devReset.reset, true);
  assert.throws(
    () => resolveSeedOptions(["--reset"], { NODE_ENV: "production" }),
    /production/i
  );
});
