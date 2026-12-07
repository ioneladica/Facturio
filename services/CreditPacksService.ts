import type { CreditPack } from "@prisma/client";
import type { CreditPackAccessor } from "../accessors/CreditPackAccessor";
import type { CreditPackData } from "../models/CreditPackViewModel";
import type { MemoryCache } from "../lib/memoryCache";

const LIST_CACHE_KEY = "credit-packs:list";
const CACHE_KEY_PREFIX = "credit-packs:";

export class CreditPacksService {
  constructor(
    private readonly accessor: CreditPackAccessor,
    private readonly cache: MemoryCache,
  ) {}

  async getAll(): Promise<CreditPack[]> {
    const cached = this.cache.get<CreditPack[]>(LIST_CACHE_KEY);
    if (cached !== undefined) return cached;

    const packs = await this.accessor.getAll();
    this.cache.set(LIST_CACHE_KEY, packs);
    return packs;
  }

  async getById(id: string): Promise<CreditPack | null> {
    const key = `${CACHE_KEY_PREFIX}id:${id}`;
    const cached = this.cache.get<CreditPack>(key);
    if (cached !== undefined) return cached;

    const pack = await this.accessor.getById(id);
    if (pack !== null) this.cache.set(key, pack);
    return pack;
  }

  async add(data: CreditPackData): Promise<CreditPack> {
    const created = await this.accessor.add(data);
    this.invalidate();
    return created;
  }

  async update(id: string, data: CreditPackData): Promise<CreditPack> {
    const updated = await this.accessor.update(id, data);
    this.invalidate();
    return updated;
  }

  async remove(id: string): Promise<CreditPack> {
    const removed = await this.accessor.remove(id);
    this.invalidate();
    return removed;
  }

  private invalidate(): void {
    this.cache.removeByPattern(CACHE_KEY_PREFIX);
  }
}
