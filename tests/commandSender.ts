import assert from "node:assert/strict";
import { CommandSender } from "../commands/CommandSender";
import type { SendWelcomeEmail } from "../commands/SendWelcomeEmail";
import {
  assertCommandQueue,
  deadLetterQueueName,
  RabbitMqConnection,
} from "../lib/rabbitMq";

// Coadă separată, ca testul să nu atingă mesajele reale.
const TEST_QUEUE = "test.commands.email";
const TEST_DLQ = deadLetterQueueName(TEST_QUEUE);

const command: SendWelcomeEmail = {
  userId: "test-user",
  name: "Ana",
  email: "ana@example.com",
};

async function testSendAndDeadLetter(): Promise<void> {
  const rabbitMq = new RabbitMqConnection();
  const channel = await (await rabbitMq.get()).createChannel();
  try {
    await assertCommandQueue(channel, TEST_QUEUE);
    await channel.purgeQueue(TEST_QUEUE);
    await channel.purgeQueue(TEST_DLQ);

    await new CommandSender(rabbitMq).send(TEST_QUEUE, command);

    const message = await channel.get(TEST_QUEUE);
    assert.ok(message, "Mesajul nu a ajuns în coadă.");
    assert.deepEqual(JSON.parse(message.content.toString()), command);
    assert.equal(message.properties.deliveryMode, 2);
    assert.ok(message.properties.messageId);
    console.log("Command received from queue, persistent, with messageId");

    // requeue: false înseamnă că mesajul merge în DLQ, nu înapoi în coadă.
    channel.nack(message, false, false);
    let dead = await channel.get(TEST_DLQ);
    for (let attempt = 0; !dead && attempt < 20; attempt++) {
      await new Promise((resolve) => setTimeout(resolve, 50));
      dead = await channel.get(TEST_DLQ);
    }
    assert.ok(dead, "Mesajul respins nu a ajuns în DLQ.");
    assert.equal(dead.properties.messageId, message.properties.messageId);
    channel.ack(dead);
    console.log("Rejected command moved to DLQ");
  } finally {
    await channel.deleteQueue(TEST_QUEUE);
    await channel.deleteQueue(TEST_DLQ);
    await rabbitMq.close();
  }
}

async function testBrokerUnavailable(): Promise<void> {
  // Pe portul 1 nu ascultă nimeni, deci simulează un RabbitMQ oprit.
  const sender = new CommandSender(
    new RabbitMqConnection("amqp://localhost:1"),
  );
  await assert.rejects(sender.send(TEST_QUEUE, command));
  console.log("Unavailable broker: send rejected, process still running");
}

async function main(): Promise<void> {
  await testBrokerUnavailable();
  await testSendAndDeadLetter();
  console.log("CommandSender tests passed.");
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
