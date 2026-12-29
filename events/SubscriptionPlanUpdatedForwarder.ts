import { assertEventExchange } from "../lib/rabbitMq";
import type { RabbitMqConnection } from "../lib/rabbitMq";
import type { Consumer } from "./EventPublisher";
import { PLAN_EVENTS_EXCHANGE } from "./SubscriptionPlanUpdated";
import type { SubscriptionPlanUpdated } from "./SubscriptionPlanUpdated";

// Duce evenimentul din proces mai departe, către toate instanțele aplicației.
export class SubscriptionPlanUpdatedForwarder
  implements Consumer<SubscriptionPlanUpdated>
{
  readonly name = "subscription_plan_forwarder";
  readonly executionPriority = 0;

  constructor(private readonly rabbitMq: RabbitMqConnection) {}

  async handleEvent(eventMessage: SubscriptionPlanUpdated): Promise<void> {
    const body = Buffer.from(JSON.stringify(eventMessage));
    const connection = await this.rabbitMq.get();
    const channel = await connection.createConfirmChannel();
    // Eroarea ajunge în EventPublisher prin await-urile de mai jos.
    channel.on("error", () => undefined);

    await assertEventExchange(channel, PLAN_EVENTS_EXCHANGE);
    // Fără routing key: un exchange fanout trimite oricum în toate cozile.
    channel.publish(PLAN_EVENTS_EXCHANGE, "", body, {
      contentType: "application/json",
    });
    await channel.waitForConfirms();
    await channel.close();
  }
}
