import type { ConsumeMessage } from "amqplib";
import { logger } from "../lib/logger";
import { assertEventExchange } from "../lib/rabbitMq";
import type { RabbitMqConnection } from "../lib/rabbitMq";
import type { Consumer } from "./EventPublisher";
import {
  PLAN_EVENTS_EXCHANGE,
  SubscriptionPlanUpdated,
} from "./SubscriptionPlanUpdated";

const RETRY_DELAY_MS = 5_000;

// Fiecare instanță a aplicației pornește un abonat, cu propria coadă.
export class PlanEventsSubscriber {
  private failureLogged = false;

  constructor(
    private readonly rabbitMq: RabbitMqConnection,
    private readonly cacheConsumer: Consumer<SubscriptionPlanUpdated>,
  ) {}

  // Nu aruncă erori: aplicația trebuie să pornească și fără RabbitMQ.
  async start(): Promise<void> {
    try {
      await this.subscribe();
      this.failureLogged = false;
      logger.info("plan_events.subscribed");
    } catch (error) {
      // O singură dată, nu la fiecare reîncercare.
      if (!this.failureLogged) {
        this.logFailure("plan_events.subscribe_failed", error);
      }
      this.failureLogged = true;
      this.retryLater();
    }
  }

  private async subscribe(): Promise<void> {
    const connection = await this.rabbitMq.get();
    const channel = await connection.createChannel();
    channel.on("error", () => undefined);

    await assertEventExchange(channel, PLAN_EVENTS_EXCHANGE);
    // Nume gol: RabbitMQ alege unul unic. exclusive: coada dispare la oprire.
    const { queue } = await channel.assertQueue("", { exclusive: true });
    await channel.bindQueue(queue, PLAN_EVENTS_EXCHANGE, "");
    await channel.consume(
      queue,
      (message) => {
        if (message) void this.handleMessage(message);
      },
      // Echivalentul lui autoAck: true din .NET.
      { noAck: true },
    );
    // Dacă RabbitMQ se oprește, coada dispare, deci ne abonăm din nou.
    channel.on("close", () => this.retryLater());
  }

  private async handleMessage(message: ConsumeMessage): Promise<void> {
    try {
      const { planId } = JSON.parse(message.content.toString()) as {
        planId: string;
      };
      await this.cacheConsumer.handleEvent(new SubscriptionPlanUpdated(planId));
      logger.info("subscription_plan.cache_invalidated", {
        entity: "subscription_plan",
        entityId: planId,
        result: "success",
      });
    } catch (error) {
      this.logFailure("plan_events.message_failed", error);
    }
  }

  private retryLater(): void {
    // unref: reîncercarea nu ține singură procesul pornit.
    setTimeout(() => void this.start(), RETRY_DELAY_MS).unref();
  }

  private logFailure(event: string, error: unknown): void {
    logger.error(event, {
      result: "failure",
      errorName: error instanceof Error ? error.name : "UnknownError",
    });
  }
}
