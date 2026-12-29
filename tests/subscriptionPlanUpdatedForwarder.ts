import assert from "node:assert/strict";
import type { Channel, GetMessage } from "amqplib";
import { ConsumerService, EventPublisher } from "../events/EventPublisher";
import {
  PLAN_EVENTS_EXCHANGE,
  SubscriptionPlanUpdated,
} from "../events/SubscriptionPlanUpdated";
import { SubscriptionPlanUpdatedForwarder } from "../events/SubscriptionPlanUpdatedForwarder";
import { createLogger } from "../lib/logger";
import { assertEventExchange, RabbitMqConnection } from "../lib/rabbitMq";

// O instanță a aplicației care rulează deja primește și ea evenimentul de test,
// dar doar își golește cache-ul.
const event = new SubscriptionPlanUpdated("test-plan");

async function waitForMessage(
  channel: Channel,
  queue: string,
): Promise<GetMessage> {
  for (let attempt = 0; attempt < 20; attempt++) {
    const message = await channel.get(queue, { noAck: true });
    if (message) return message;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  throw new Error(`Niciun mesaj în coada ${queue}.`);
}

async function testEveryQueueReceivesEvent(): Promise<void> {
  const rabbitMq = new RabbitMqConnection();
  try {
    const channel = await (await rabbitMq.get()).createChannel();
    await assertEventExchange(channel, PLAN_EVENTS_EXCHANGE);

    // Două cozi temporare, ca două instanțe ale aplicației.
    const queues: string[] = [];
    for (let instance = 0; instance < 2; instance++) {
      const { queue } = await channel.assertQueue("", { exclusive: true });
      await channel.bindQueue(queue, PLAN_EVENTS_EXCHANGE, "");
      queues.push(queue);
    }

    await new SubscriptionPlanUpdatedForwarder(rabbitMq).handleEvent(event);

    for (const queue of queues) {
      const message = await waitForMessage(channel, queue);
      assert.deepEqual(JSON.parse(message.content.toString()), {
        planId: "test-plan",
      });
    }
    console.log("One event: both queues received a copy");
  } finally {
    await rabbitMq.close();
  }
}

async function testBrokerFailureIsIsolated(): Promise<void> {
  const errors: string[] = [];
  const calls: string[] = [];
  const consumers = new ConsumerService();
  // Pe portul 1 nu ascultă nimeni, deci simulează un RabbitMQ oprit.
  consumers.register(
    SubscriptionPlanUpdated,
    new SubscriptionPlanUpdatedForwarder(
      new RabbitMqConnection("amqp://localhost:1"),
    ),
  );
  consumers.register(SubscriptionPlanUpdated, {
    name: "local",
    executionPriority: 1,
    handleEvent: ({ planId }) => {
      calls.push(planId);
    },
  });
  const log = createLogger({
    info: () => undefined,
    warn: () => undefined,
    error: (line) => errors.push(line),
  });

  await new EventPublisher(consumers, log).publish(event);

  assert.deepEqual(calls, ["test-plan"]);
  assert.equal(errors.length, 1);
  assert.equal(
    JSON.parse(errors[0]).event,
    "event_consumer.subscription_plan_forwarder_failed",
  );
  console.log("Unavailable broker: failure logged, local consumer still ran");
}

async function main(): Promise<void> {
  await testBrokerFailureIsIsolated();
  await testEveryQueueReceivesEvent();
  console.log("SubscriptionPlanUpdatedForwarder tests passed.");
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
