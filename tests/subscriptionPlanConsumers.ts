import assert from "node:assert/strict";
import { ConsumerService, EventPublisher } from "../events/EventPublisher";
import { SubscriptionPlanAuditConsumer } from "../events/SubscriptionPlanAuditConsumer";
import { SubscriptionPlanCacheConsumer } from "../events/SubscriptionPlanCacheConsumer";
import { SubscriptionPlanUpdated } from "../events/SubscriptionPlanUpdated";
import { createLogger } from "../lib/logger";
import { MemoryCache } from "../lib/memoryCache";

const PLAN_ID = "3f2b8c1e-5d47-4a90-9b1c-7e6f0a2d4c58";

function createFixture() {
  const lines: string[] = [];
  const log = createLogger({
    info: (line) => lines.push(line),
    warn: (line) => lines.push(line),
    error: (line) => lines.push(line),
  });
  const cache = new MemoryCache();
  cache.set("subscription-plans:list", ["old list"]);
  cache.set(`subscription-plans:id:${PLAN_ID}`, "old plan");
  cache.set("credit-packs:list", "keep");
  return { lines, log, cache };
}

function testCacheConsumer(): void {
  const { cache } = createFixture();
  new SubscriptionPlanCacheConsumer(cache).handleEvent(
    new SubscriptionPlanUpdated(PLAN_ID),
  );

  assert.equal(cache.isSet("subscription-plans:list"), false);
  assert.equal(cache.isSet(`subscription-plans:id:${PLAN_ID}`), false);
  assert.equal(cache.get<string>("credit-packs:list"), "keep");
  console.log("Cache consumer: plan entries removed, other entries kept");
}

function testAuditConsumer(): void {
  const { lines, log } = createFixture();
  const consumer = new SubscriptionPlanAuditConsumer(log);
  consumer.handleEvent(new SubscriptionPlanUpdated(PLAN_ID));

  const entry = JSON.parse(lines[0]);
  assert.equal(entry.level, "info");
  assert.equal(entry.event, "subscription_plan.updated");
  assert.deepEqual(entry.metadata, {
    entity: "subscription_plan",
    entityId: PLAN_ID,
    operation: "update",
    result: "success",
  });
  console.log(`Audit consumer: ${lines[0]}`);

  // Loggerul acceptă doar valori care arată ca un id.
  consumer.handleEvent(new SubscriptionPlanUpdated("person@example.com"));
  assert.equal(lines[1].includes("person@example.com"), false);
}

async function testBothConsumersReact(): Promise<void> {
  const { lines, log, cache } = createFixture();
  const consumers = new ConsumerService();
  consumers.register(
    SubscriptionPlanUpdated,
    new SubscriptionPlanAuditConsumer(log),
  );
  consumers.register(
    SubscriptionPlanUpdated,
    new SubscriptionPlanCacheConsumer(cache),
  );

  await new EventPublisher(consumers, log).publish(
    new SubscriptionPlanUpdated(PLAN_ID),
  );

  assert.equal(cache.isSet("subscription-plans:list"), false);
  assert.equal(lines.length, 1);
  assert.equal(JSON.parse(lines[0]).event, "subscription_plan.updated");
  console.log("One event: both consumers reacted");
}

async function main(): Promise<void> {
  testCacheConsumer();
  testAuditConsumer();
  await testBothConsumersReact();
  console.log("Subscription plan consumers tests passed.");
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
