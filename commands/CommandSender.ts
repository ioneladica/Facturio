import { randomUUID } from "node:crypto";
import { assertCommandQueue } from "../lib/rabbitMq";
import type { RabbitMqConnection } from "../lib/rabbitMq";

export class CommandSender {
  constructor(private readonly rabbitMq: RabbitMqConnection) {}

  async send<T extends object>(queue: string, command: T): Promise<void> {
    const body = Buffer.from(JSON.stringify(command));
    const connection = await this.rabbitMq.get();
    const channel = await connection.createConfirmChannel();
    // Eroarea ajunge la apelant prin await-urile de mai jos.
    channel.on("error", () => undefined);

    await assertCommandQueue(channel, queue);
    channel.sendToQueue(queue, body, {
      persistent: true,
      messageId: randomUUID(),
      contentType: "application/json",
    });
    // Continuăm doar după ce RabbitMQ confirmă că a primit mesajul.
    await channel.waitForConfirms();
    await channel.close();
  }
}
