import assert from "node:assert/strict";
import { PlanEventsSubscriber } from "../events/PlanEventsSubscriber";
import { SubscriptionPlanCacheConsumer } from "../events/SubscriptionPlanCacheConsumer";
import { SubscriptionPlanUpdated } from "../events/SubscriptionPlanUpdated";
import { SubscriptionPlanUpdatedForwarder } from "../events/SubscriptionPlanUpdatedForwarder";
import { MemoryCache } from "../lib/memoryCache";
import { RabbitMqConnection } from "../lib/rabbitMq";

const LIST_KEY = "subscription-plans:list";

// Fiecare instanță are conexiunea și cache-ul ei, ca două aplicații pornite.
async function startInstance() {
  const rabbitMq = new RabbitMqConnection();
  // Eșuează aici, cu mesaj clar, dacă RabbitMQ este oprit.
  await rabbitMq.get();
  const cache = new MemoryCache();
  await new PlanEventsSubscriber(
    rabbitMq,
    new SubscriptionPlanCacheConsumer(cache),
  ).start();
  cache.set(LIST_KEY, ["old price"]);
  cache.set("credit-packs:list", "keep");
  return { rabbitMq, cache };
}

async function waitUntilCleared(cache: MemoryCache): Promise<void> {
  for (let attempt = 0; attempt < 20 && cache.isSet(LIST_KEY); attempt++) {
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  assert.equal(cache.isSet(LIST_KEY), false);
}

async function main(): Promise<void> {
  const first = await startInstance();
  const second = await startInstance();
  try {
    // Doar prima instanță trimite evenimentul.
    await new SubscriptionPlanUpdatedForwarder(first.rabbitMq).handleEvent(
      new SubscriptionPlanUpdated("test-plan"),
    );

    await waitUntilCleared(first.cache);
    await waitUntilCleared(second.cache);
    assert.equal(first.cache.get<string>("credit-packs:list"), "keep");
    assert.equal(second.cache.get<string>("credit-packs:list"), "keep");
    console.log("One event: both instances cleared their plan cache");
  } finally {
    await first.rabbitMq.close();
    await second.rabbitMq.close();
  }
  console.log("PlanEventsSubscriber tests passed.");
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
