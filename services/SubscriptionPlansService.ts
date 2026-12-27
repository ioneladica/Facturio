import { Prisma } from "@prisma/client";
import type { SubscriptionPlan } from "@prisma/client";
import type { SubscriptionPlanAccessor } from "../accessors/SubscriptionPlanAccessor";
import type { EventPublisher } from "../events/EventPublisher";
import { SubscriptionPlanUpdated } from "../events/SubscriptionPlanUpdated";
import { logger } from "../lib/logger";
import type { SubscriptionPlanData } from "../models/SubscriptionPlanViewModel";
import type { MemoryCache } from "../lib/memoryCache";

const LIST_CACHE_KEY = "subscription-plans:list";
export const CACHE_KEY_PREFIX = "subscription-plans:";
type MutationOperation = "create" | "update" | "delete";

function logMutationFailure(
  operation: MutationOperation,
  error: unknown,
): void {
  const isPrismaError =
    error instanceof Prisma.PrismaClientKnownRequestError;
  const isExpectedConflict =
    isPrismaError && (error.code === "P2002" || error.code === "P2003");
  const metadata = {
    entity: "subscription_plan" as const,
    operation,
    result: "failure" as const,
    ...(isPrismaError ? { errorCode: error.code } : {}),
  };
  const event = `subscription_plan.${operation}_failed`;

  if (isExpectedConflict) logger.warn(event, metadata);
  else logger.error(event, metadata);
}

export class SubscriptionPlansService {
  constructor(
    private readonly accessor: SubscriptionPlanAccessor,
    private readonly cache: MemoryCache,
    private readonly eventPublisher: EventPublisher,
  ) {}

  async getAll(): Promise<SubscriptionPlan[]> {
    const cached = this.cache.get<SubscriptionPlan[]>(LIST_CACHE_KEY);
    if (cached !== undefined) return cached;

    const plans = await this.accessor.getAll();
    this.cache.set(LIST_CACHE_KEY, plans);
    return plans;
  }

  async getById(id: string): Promise<SubscriptionPlan | null> {
    const key = `${CACHE_KEY_PREFIX}id:${id}`;
    const cached = this.cache.get<SubscriptionPlan>(key);
    if (cached !== undefined) return cached;

    const plan = await this.accessor.getById(id);
    if (plan !== null) this.cache.set(key, plan);
    return plan;
  }

  async add(data: SubscriptionPlanData): Promise<SubscriptionPlan> {
    let created: SubscriptionPlan;
    try {
      created = await this.accessor.add(data);
    } catch (error) {
      logMutationFailure("create", error);
      throw error;
    }

    this.invalidate();
    logger.info("subscription_plan.created", {
      entity: "subscription_plan",
      operation: "create",
      result: "success",
    });
    return created;
  }

  async update(
    id: string,
    data: SubscriptionPlanData,
  ): Promise<SubscriptionPlan> {
    let updated: SubscriptionPlan;
    try {
      updated = await this.accessor.update(id, data);
    } catch (error) {
      logMutationFailure("update", error);
      throw error;
    }

    // Așteptăm consumatorii: ruta API recitește planul imediat după salvare.
    await this.eventPublisher.publish(new SubscriptionPlanUpdated(id));
    return updated;
  }

  async remove(id: string): Promise<SubscriptionPlan> {
    let removed: SubscriptionPlan;
    try {
      removed = await this.accessor.remove(id);
    } catch (error) {
      logMutationFailure("delete", error);
      throw error;
    }

    this.invalidate();
    logger.info("subscription_plan.deleted", {
      entity: "subscription_plan",
      operation: "delete",
      result: "success",
    });
    return removed;
  }

  private invalidate(): void {
    this.cache.removeByPattern(CACHE_KEY_PREFIX);
  }
}
