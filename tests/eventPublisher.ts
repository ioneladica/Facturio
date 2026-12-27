import assert from "node:assert/strict";
import { ConsumerService, EventPublisher } from "../events/EventPublisher";
import type { Consumer } from "../events/EventPublisher";
import { SubscriptionPlanUpdated } from "../events/SubscriptionPlanUpdated";
import { createLogger } from "../lib/logger";

class OtherEvent {
  constructor(readonly otherId: string) {}
}

function createFixture() {
  const calls: string[] = [];
  const errors: string[] = [];
  const consumers = new ConsumerService();
  const log = createLogger({
    info: () => undefined,
    warn: () => undefined,
    error: (line) => errors.push(line),
  });
  const publisher = new EventPublisher(consumers, log);

  const consumer = (
    name: string,
    executionPriority: number,
    error?: Error,
  ): Consumer<SubscriptionPlanUpdated> => ({
    name,
    executionPriority,
    handleEvent: async (eventMessage) => {
      // Simulează o operație asincronă, ca să verificăm că publish așteaptă.
      await new Promise((resolve) => setTimeout(resolve, 5));
      calls.push(`${name}:${eventMessage.planId}`);
      if (error) throw error;
    },
  });

  return { calls, errors, consumers, publisher, consumer };
}

async function testPriorityOrder(): Promise<void> {
  const { calls, errors, consumers, publisher, consumer } = createFixture();
  consumers.register(SubscriptionPlanUpdated, consumer("second", 2));
  consumers.register(SubscriptionPlanUpdated, consumer("first", 1));

  await publisher.publish(new SubscriptionPlanUpdated("basic"));

  assert.deepEqual(calls, ["first:basic", "second:basic"]);
  assert.equal(errors.length, 0);
  console.log(`Execution order: ${calls.join(", ")}`);
}

async function testFailureIsIsolated(): Promise<void> {
  const { calls, errors, consumers, publisher, consumer } = createFixture();
  consumers.register(
    SubscriptionPlanUpdated,
    consumer("broken", 1, new TypeError("private details")),
  );
  consumers.register(SubscriptionPlanUpdated, consumer("healthy", 2));

  await publisher.publish(new SubscriptionPlanUpdated("basic"));

  assert.deepEqual(calls, ["broken:basic", "healthy:basic"]);
  assert.equal(errors.length, 1);
  const entry = JSON.parse(errors[0]);
  assert.equal(entry.event, "event_consumer.broken_failed");
  assert.deepEqual(entry.metadata, {
    result: "failure",
    errorName: "TypeError",
  });
  assert.equal(errors[0].includes("private details"), false);
  console.log(`Logged failure: ${entry.event}; healthy consumer still ran`);
}

async function testOnlyMatchingConsumersRun(): Promise<void> {
  const { calls, consumers, publisher, consumer } = createFixture();
  consumers.register(SubscriptionPlanUpdated, consumer("plan", 1));

  await publisher.publish(new OtherEvent("other"));

  assert.deepEqual(calls, []);
}

async function main(): Promise<void> {
  await testPriorityOrder();
  await testFailureIsIsolated();
  await testOnlyMatchingConsumersRun();
  console.log("EventPublisher tests passed.");
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
