import type { MemoryCache } from "../lib/memoryCache";
import { CACHE_KEY_PREFIX } from "../services/SubscriptionPlansService";
import type { Consumer } from "./EventPublisher";
import type { SubscriptionPlanUpdated } from "./SubscriptionPlanUpdated";

export class SubscriptionPlanCacheConsumer
  implements Consumer<SubscriptionPlanUpdated>
{
  readonly name = "subscription_plan_cache";
  readonly executionPriority = 1;

  constructor(private readonly cache: MemoryCache) {}

  // Golește toate planurile, nu doar pe cel modificat: lista îl conține și ea,
  // iar un plan nou implicit schimbă și vechiul plan implicit.
  handleEvent(_eventMessage: SubscriptionPlanUpdated): void {
    this.cache.removeByPattern(CACHE_KEY_PREFIX);
  }
}
