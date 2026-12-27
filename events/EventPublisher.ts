import { logger } from "../lib/logger";

export interface Consumer<T> {
  // Apare în log când consumatorul eșuează.
  readonly name: string;
  // Valorile mai mici rulează primele.
  readonly executionPriority: number;
  handleEvent(eventMessage: T): void | Promise<void>;
}

type EventType<T> = new (...args: never[]) => T;

export class ConsumerService {
  private readonly consumers = new Map<unknown, Consumer<unknown>[]>();

  register<T extends object>(
    eventType: EventType<T>,
    consumer: Consumer<T>,
  ): void {
    const registered = this.consumers.get(eventType) ?? [];
    this.consumers.set(eventType, [
      ...registered,
      consumer as Consumer<unknown>,
    ]);
  }

  getConsumers<T extends object>(eventMessage: T): Consumer<T>[] {
    const registered = this.consumers.get(eventMessage.constructor) ?? [];
    return [...registered].sort(
      (first, second) => first.executionPriority - second.executionPriority,
    );
  }
}

export class EventPublisher {
  constructor(
    private readonly consumerService: ConsumerService,
    private readonly log: Pick<typeof logger, "error"> = logger,
  ) {}

  async publish<T extends object>(eventMessage: T): Promise<void> {
    for (const consumer of this.consumerService.getConsumers(eventMessage)) {
      try {
        await consumer.handleEvent(eventMessage);
      } catch (error) {
        // Eroarea unui consumator nu îi oprește pe ceilalți.
        this.log.error(`event_consumer.${consumer.name}_failed`, {
          result: "failure",
          ...(error instanceof Error ? { errorName: error.name } : {}),
        });
      }
    }
  }
}
