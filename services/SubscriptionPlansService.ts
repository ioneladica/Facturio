import type { SubscriptionPlan } from "@prisma/client";
import type { SubscriptionPlanAccessor } from "../accessors/SubscriptionPlanAccessor";
import type { SubscriptionPlanData } from "../models/SubscriptionPlanViewModel";
import type { MemoryCache } from "../lib/memoryCache";

const LIST_CACHE_KEY = "subscription-plans:list";
const CACHE_KEY_PREFIX = "subscription-plans:";

export class SubscriptionPlansService {
  constructor(
    private readonly accessor: SubscriptionPlanAccessor,
    private readonly cache: MemoryCache,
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
    const created = await this.accessor.add(data);
    this.invalidate();
    return created;
  }

  async update(
    id: string,
    data: SubscriptionPlanData,
  ): Promise<SubscriptionPlan> {
    const updated = await this.accessor.update(id, data);
    this.invalidate();
    return updated;
  }

  async remove(id: string): Promise<SubscriptionPlan> {
    const removed = await this.accessor.remove(id);
    this.invalidate();
    return removed;
  }

  private invalidate(): void {
    this.cache.removeByPattern(CACHE_KEY_PREFIX);
  }
}
