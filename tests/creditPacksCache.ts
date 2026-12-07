import assert from "node:assert/strict";
import { Prisma } from "@prisma/client";
import type { CreditPack } from "@prisma/client";
import type { CreditPackAccessor } from "../accessors/CreditPackAccessor";
import { MemoryCache } from "../lib/memoryCache";
import type { CreditPackData } from "../models/CreditPackViewModel";
import { CreditPacksService } from "../services/CreditPacksService";

type Operation = "add" | "update" | "remove";

const writeData: CreditPackData = {
  name: "New pack",
  credits: 25,
  price: 50,
  description: "Test pack",
  isActive: true,
};

function pack(id: string, name: string): CreditPack {
  return {
    id,
    name,
    credits: 10,
    price: new Prisma.Decimal("10"),
    description: null,
    isActive: true,
    createdAt: new Date(0),
    updatedAt: new Date(0),
  };
}

function createFixture(ttlMs = 60_000) {
  let now = 0;
  let failNext: Operation | undefined;
  let failure: Error | undefined;
  const cache = new MemoryCache(ttlMs, () => now);
  const calls = { getAll: 0, getById: 0, add: 0, update: 0, remove: 0 };
  const records = new Map([
    ["starter", pack("starter", "Starter")],
    ["pro", pack("pro", "Pro")],
  ]);
  const failIfRequested = (operation: Operation) => {
    if (failNext === operation) {
      failNext = undefined;
      throw failure;
    }
  };
  const accessorFake = {
    getAll: async () => {
      calls.getAll++;
      return [...records.values()];
    },
    getById: async (id: string) => {
      calls.getById++;
      return records.get(id) ?? null;
    },
    add: async () => {
      calls.add++;
      failIfRequested("add");
      const created = pack("new", "New pack");
      records.set(created.id, created);
      return created;
    },
    update: async (id: string) => {
      calls.update++;
      failIfRequested("update");
      const updated = pack(id, "Updated pack");
      records.set(id, updated);
      return updated;
    },
    remove: async (id: string) => {
      calls.remove++;
      failIfRequested("remove");
      const removed = records.get(id);
      if (!removed) throw new Error("Credit pack not found");
      records.delete(id);
      return removed;
    },
  };
  // Prisma accessors return branded PrismaPromise values; this fake uses ordinary promises.
  const accessor = accessorFake as unknown as CreditPackAccessor;
  const service = new CreditPacksService(accessor, cache);

  return {
    service,
    cache,
    calls,
    records,
    advanceTime: (milliseconds: number) => {
      now += milliseconds;
    },
    fail: (operation: Operation, error: Error) => {
      failNext = operation;
      failure = error;
    },
  };
}

async function warmCache(
  service: CreditPacksService,
  cache: MemoryCache,
): Promise<void> {
  await service.getAll();
  await service.getById("starter");
  await service.getById("pro");
  cache.set("unrelated:key", "keep");
}

async function testReadsAndExpiration(): Promise<void> {
  const fixture = createFixture();
  const firstList = await fixture.service.getAll();
  assert.equal(fixture.calls.getAll, 1);
  assert.strictEqual(fixture.cache.get("credit-packs:list"), firstList);
  assert.strictEqual(await fixture.service.getAll(), firstList);
  assert.equal(fixture.calls.getAll, 1);

  const firstPack = await fixture.service.getById("starter");
  assert.ok(firstPack);
  assert.equal(fixture.calls.getById, 1);
  assert.strictEqual(await fixture.service.getById("starter"), firstPack);
  assert.equal(fixture.calls.getById, 1);
  assert.equal(await fixture.service.getById("missing"), null);
  assert.equal(await fixture.service.getById("missing"), null);
  assert.equal(fixture.calls.getById, 3);
  console.log("CreditPack getAll accessor calls: MISS=1, after HIT=1");
  console.log(
    "CreditPack getById accessor calls: first MISS=1, after HIT=1; missing lookups=2",
  );

  const expiring = createFixture(100);
  await expiring.service.getAll();
  await expiring.service.getById("starter");
  expiring.advanceTime(100);
  await expiring.service.getAll();
  await expiring.service.getById("starter");
  assert.equal(expiring.calls.getAll, 2);
  assert.equal(expiring.calls.getById, 2);
}

async function testSuccessfulInvalidation(): Promise<void> {
  const fixture = createFixture();
  const invalidatedKeys = [
    "credit-packs:list",
    "credit-packs:id:starter",
    "credit-packs:id:pro",
  ];

  for (const operation of ["add", "update", "remove"] as const) {
    fixture.cache.clear();
    await warmCache(fixture.service, fixture.cache);
    const allCalls = fixture.calls.getAll;
    const idCalls = fixture.calls.getById;

    if (operation === "add") await fixture.service.add(writeData);
    if (operation === "update") await fixture.service.update("starter", writeData);
    if (operation === "remove") await fixture.service.remove("starter");

    for (const key of invalidatedKeys) assert.equal(fixture.cache.isSet(key), false);
    assert.equal(fixture.cache.get<string>("unrelated:key"), "keep");
    await fixture.service.getAll();
    await fixture.service.getById("pro");
    assert.equal(fixture.calls.getAll, allCalls + 1);
    assert.equal(fixture.calls.getById, idCalls + 1);
  }
}

async function testFailedWritesPreserveCache(): Promise<void> {
  for (const operation of ["add", "update", "remove"] as const) {
    const fixture = createFixture();
    await warmCache(fixture.service, fixture.cache);
    const cachedList = fixture.cache.get<CreditPack[]>("credit-packs:list");
    const cachedPack = fixture.cache.get<CreditPack>("credit-packs:id:pro");
    const error = new Error(`${operation} failed`);
    fixture.fail(operation, error);

    const write = operation === "add"
      ? fixture.service.add(writeData)
      : operation === "update"
        ? fixture.service.update("starter", writeData)
        : fixture.service.remove("starter");
    await assert.rejects(write, (caught: unknown) => caught === error);

    assert.strictEqual(await fixture.service.getAll(), cachedList);
    assert.strictEqual(await fixture.service.getById("pro"), cachedPack);
    if (operation === "remove") assert.equal(fixture.records.has("starter"), true);
    assert.equal(fixture.calls.getAll, 1);
    assert.equal(fixture.calls.getById, 2);
  }
}

async function main(): Promise<void> {
  await testReadsAndExpiration();
  await testSuccessfulInvalidation();
  await testFailedWritesPreserveCache();
  console.log("CreditPacksService cache tests passed.");
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
