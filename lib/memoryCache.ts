// TTL values use milliseconds.
const DEFAULT_TTL_MS = 60_000;

type CacheEntry = {
  value: unknown;
  expiresAt: number;
};

export class MemoryCache {
  private readonly entries = new Map<string, CacheEntry>();

  constructor(
    private readonly defaultTtlMs = DEFAULT_TTL_MS,
    private readonly now: () => number = Date.now,
  ) {
    if (!Number.isFinite(defaultTtlMs) || defaultTtlMs < 0) {
      throw new RangeError("Default TTL must be a non-negative number of milliseconds.");
    }
  }

  get<T>(key: string): T | undefined {
    const entry = this.entries.get(key);
    if (!entry) return undefined;

    if (entry.expiresAt <= this.now()) {
      this.entries.delete(key);
      return undefined;
    }

    return entry.value as T;
  }

  set<T>(key: string, value: T, ttlMs = this.defaultTtlMs): void {
    if (value === undefined) {
      throw new TypeError("Undefined values cannot be cached.");
    }
    if (!Number.isFinite(ttlMs) || ttlMs < 0) {
      throw new RangeError("TTL must be a non-negative number of milliseconds.");
    }

    this.entries.set(key, {
      value,
      expiresAt: this.now() + ttlMs,
    });
  }

  isSet(key: string): boolean {
    return this.get(key) !== undefined;
  }

  remove(key: string): void {
    this.entries.delete(key);
  }

  removeByPattern(prefix: string): void {
    for (const key of this.entries.keys()) {
      if (key.startsWith(prefix)) this.entries.delete(key);
    }
  }

  clear(): void {
    this.entries.clear();
  }
}

// Next.js încarcă separat codul de pornire și rutele API. Fără globalThis,
// fiecare ar primi alt cache, iar evenimentele l-ar goli pe cel greșit.
const globalStore = globalThis as typeof globalThis & {
  facturioMemoryCache?: MemoryCache;
};

export const memoryCache = (globalStore.facturioMemoryCache ??=
  new MemoryCache());
