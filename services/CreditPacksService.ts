import { Prisma } from "@prisma/client";
import type { CreditPack } from "@prisma/client";
import type { CreditPackAccessor } from "../accessors/CreditPackAccessor";
import { logger } from "../lib/logger";
import type { CreditPackData } from "../models/CreditPackViewModel";
import type { MemoryCache } from "../lib/memoryCache";

const LIST_CACHE_KEY = "credit-packs:list";
const CACHE_KEY_PREFIX = "credit-packs:";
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
    entity: "credit_pack" as const,
    operation,
    result: "failure" as const,
    ...(isPrismaError ? { errorCode: error.code } : {}),
  };
  const event = `credit_pack.${operation}_failed`;

  if (isExpectedConflict) logger.warn(event, metadata);
  else logger.error(event, metadata);
}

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
    let created: CreditPack;
    try {
      created = await this.accessor.add(data);
    } catch (error) {
      logMutationFailure("create", error);
      throw error;
    }

    this.invalidate();
    logger.info("credit_pack.created", {
      entity: "credit_pack",
      operation: "create",
      result: "success",
    });
    return created;
  }

  async update(id: string, data: CreditPackData): Promise<CreditPack> {
    let updated: CreditPack;
    try {
      updated = await this.accessor.update(id, data);
    } catch (error) {
      logMutationFailure("update", error);
      throw error;
    }

    this.invalidate();
    logger.info("credit_pack.updated", {
      entity: "credit_pack",
      operation: "update",
      result: "success",
    });
    return updated;
  }

  async remove(id: string): Promise<CreditPack> {
    let removed: CreditPack;
    try {
      removed = await this.accessor.remove(id);
    } catch (error) {
      logMutationFailure("delete", error);
      throw error;
    }

    this.invalidate();
    logger.info("credit_pack.deleted", {
      entity: "credit_pack",
      operation: "delete",
      result: "success",
    });
    return removed;
  }

  private invalidate(): void {
    this.cache.removeByPattern(CACHE_KEY_PREFIX);
  }
}
