import assert from "node:assert/strict";
import { createLogger } from "../lib/logger";

type CapturedEntry = {
  method: "info" | "warn" | "error";
  line: string;
};

const captured: CapturedEntry[] = [];
const logger = createLogger({
  info: (line) => captured.push({ method: "info", line }),
  warn: (line) => captured.push({ method: "warn", line }),
  error: (line) => captured.push({ method: "error", line }),
});

logger.info("subscription_plan.created", {
  entity: "subscription_plan",
  operation: "create",
  result: "success",
  count: 1,
});
logger.warn("operation.failed", {
  entity: "credit_pack",
  operation: "delete",
  result: "failure",
  errorCode: "P2003",
  errorName: "PrismaClientKnownRequestError",
});

const rawError = new Error("password=must-not-appear");
const unsafeMetadata = {
  entity: "user" as const,
  operation: "update" as const,
  result: "failure" as const,
  errorCode: "P2002",
  errorName: "Error: password=must-not-appear",
  password: "secret",
  passwordHash: "hash",
  token: "token-value",
  cookie: "cookie-value",
  authorization: "header-value",
  email: "person@example.com",
  exception: rawError,
};
logger.error("operation.failed", unsafeMetadata);
logger.info("application.started");

assert.equal(captured.length, 4);
assert.deepEqual(
  captured.map(({ method }) => method),
  ["info", "warn", "error", "info"],
);

const entries = captured.map(({ line }) => JSON.parse(line) as {
  timestamp: string;
  level: string;
  event: string;
  metadata?: Record<string, unknown>;
});

assert.equal(entries[0].level, "info");
assert.equal(entries[0].event, "subscription_plan.created");
assert.deepEqual(entries[0].metadata, {
  entity: "subscription_plan",
  operation: "create",
  result: "success",
  count: 1,
});
assert.equal(entries[1].level, "warn");
assert.equal(entries[1].event, "operation.failed");
assert.deepEqual(entries[1].metadata, {
  entity: "credit_pack",
  operation: "delete",
  result: "failure",
  errorCode: "P2003",
  errorName: "PrismaClientKnownRequestError",
});
assert.equal(entries[2].level, "error");
assert.deepEqual(entries[2].metadata, {
  entity: "user",
  operation: "update",
  result: "failure",
  errorCode: "P2002",
});
assert.equal(entries[3].level, "info");
assert.equal(entries[3].event, "application.started");
assert.equal("metadata" in entries[3], false);

for (const entry of entries) {
  const date = new Date(entry.timestamp);
  assert.equal(Number.isNaN(date.getTime()), false);
  assert.equal(date.toISOString(), entry.timestamp);
}

const output = captured.map(({ line }) => line).join("\n");
for (const sensitiveValue of [
  "secret",
  "hash",
  "token-value",
  "cookie-value",
  "header-value",
  "person@example.com",
  rawError.message,
]) {
  assert.equal(output.includes(sensitiveValue), false);
}

console.log("Logger tests passed.");
