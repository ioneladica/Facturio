import { connect } from "amqplib";
import type { Channel, ChannelModel } from "amqplib";

const DEFAULT_URL = "amqp://guest:guest@localhost:5672";
const CONNECT_TIMEOUT_MS = 3_000;

export class RabbitMqConnection {
  private connection: Promise<ChannelModel> | undefined;

  constructor(
    private readonly url = process.env.RABBITMQ_URL || DEFAULT_URL,
  ) {}

  // Se conectează la prima folosire, ca aplicația să pornească și fără RabbitMQ.
  get(): Promise<ChannelModel> {
    this.connection ??= this.open();
    return this.connection;
  }

  async close(): Promise<void> {
    const connection = await this.connection;
    await connection?.close();
  }

  private async open(): Promise<ChannelModel> {
    try {
      const connection = await connect(this.url, {
        timeout: CONNECT_TIMEOUT_MS,
      });
      // Fără un listener pe "error", Node.js ar opri tot procesul.
      connection.on("error", () => undefined);
      connection.on("close", () => {
        this.connection = undefined;
      });
      return connection;
    } catch (error) {
      // Permite o nouă încercare la următoarea comandă.
      this.connection = undefined;
      throw error;
    }
  }
}

export const rabbitMq = new RabbitMqConnection();

export function deadLetterQueueName(queue: string): string {
  return `${queue}.dlq`;
}

// Un exchange fanout copiază fiecare mesaj în toate cozile legate de el.
export async function assertEventExchange(
  channel: Channel,
  exchange: string,
): Promise<void> {
  await channel.assertExchange(exchange, "fanout", { durable: true });
}

// Producătorul și Workerul trebuie să declare coada cu aceleași setări,
// altfel RabbitMQ refuză declararea.
export async function assertCommandQueue(
  channel: Channel,
  queue: string,
): Promise<void> {
  const deadLetterQueue = deadLetterQueueName(queue);
  await channel.assertQueue(deadLetterQueue, { durable: true });
  await channel.assertQueue(queue, {
    durable: true,
    // Mesajele respinse de Worker sunt mutate de RabbitMQ în DLQ.
    deadLetterExchange: "",
    deadLetterRoutingKey: deadLetterQueue,
  });
}
