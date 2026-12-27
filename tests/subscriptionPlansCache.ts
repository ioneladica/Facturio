import assert from "node:assert/strict";
import { Prisma } from "@prisma/client";
import type { SubscriptionPlan } from "@prisma/client";
import type { SubscriptionPlanAccessor } from "../accessors/SubscriptionPlanAccessor";
import { ConsumerService, EventPublisher } from "../events/EventPublisher";
import { SubscriptionPlanCacheConsumer } from "../events/SubscriptionPlanCacheConsumer";
import { SubscriptionPlanUpdated } from "../events/SubscriptionPlanUpdated";
import { MemoryCache } from "../lib/memoryCache";
import type { SubscriptionPlanData } from "../models/SubscriptionPlanViewModel";
import { SubscriptionPlansService } from "../services/SubscriptionPlansService";

type Operation = "add" | "update" | "remove";

const writeData: SubscriptionPlanData = {
  name: "New plan",
  description: null,
  price: 30,
  billingPeriod: "MONTHLY",
  invoiceLimit: 10,
  isDefault: false,
  isActive: true,
};

function plan(id: string, name: string): SubscriptionPlan {
  return {
    id,
    name,
    description: null,
    price: new Prisma.Decimal("10"),
    billingPeriod: "MONTHLY",
    invoiceLimit: 10,
    isDefault: false,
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
    ["basic", plan("basic", "Basic")],
    ["pro", plan("pro", "Pro")],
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
      const created = plan("new", "New plan");
      records.set(created.id, created);
      return created;
    },
    update: async (id: string) => {
      calls.update++;
      failIfRequested("update");
      const updated = plan(id, "Updated plan");
      records.set(id, updated);
      return updated;
    },
    remove: async (id: string) => {
      calls.remove++;
      failIfRequested("remove");
      const removed = records.get(id);
      if (!removed) throw new Error("Plan not found");
      records.delete(id);
      return removed;
    },
  };
  // Prisma accessors return branded PrismaPromise values; this fake uses ordinary promises.
  const accessor = accessorFake as unknown as SubscriptionPlanAccessor;
  const publishedPlanIds: string[] = [];
  const consumers = new ConsumerService();
  consumers.register(
    SubscriptionPlanUpdated,
    new SubscriptionPlanCacheConsumer(cache),
  );
  consumers.register(SubscriptionPlanUpdated, {
    name: "recorder",
    executionPriority: 2,
    handleEvent: ({ planId }) => {
      publishedPlanIds.push(planId);
    },
  });
  const service = new SubscriptionPlansService(
    accessor,
    cache,
    new EventPublisher(consumers),
  );

  return {
    service,
    cache,
    calls,
    records,
    publishedPlanIds,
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
  service: SubscriptionPlansService,
  cache: MemoryCache,
): Promise<void> {
  await service.getAll();
  await service.getById("basic");
  await service.getById("pro");
  cache.set("unrelated:key", "keep");
}

async function testReadsAndExpiration(): Promise<void> {
  const fixture = createFixture();
  const firstList = await fixture.service.getAll();
  assert.equal(fixture.calls.getAll, 1);
  assert.strictEqual(fixture.cache.get("subscription-plans:list"), firstList);
  assert.strictEqual(await fixture.service.getAll(), firstList);
  assert.equal(fixture.calls.getAll, 1);

  const firstPlan = await fixture.service.getById("basic");
  assert.ok(firstPlan);
  assert.equal(fixture.calls.getById, 1);
  assert.strictEqual(await fixture.service.getById("basic"), firstPlan);
  assert.equal(fixture.calls.getById, 1);
  assert.equal(await fixture.service.getById("missing"), null);
  assert.equal(await fixture.service.getById("missing"), null);
  assert.equal(fixture.calls.getById, 3);
  console.log("SubscriptionPlan getAll accessor calls: MISS=1, after HIT=1");
  console.log(
    "SubscriptionPlan getById accessor calls: first MISS=1, after HIT=1; missing lookups=2",
  );

  const expiring = createFixture(100);
  await expiring.service.getAll();
  await expiring.service.getById("basic");
  expiring.advanceTime(100);
  await expiring.service.getAll();
  await expiring.service.getById("basic");
  assert.equal(expiring.calls.getAll, 2);
  assert.equal(expiring.calls.getById, 2);
}

async function testSuccessfulInvalidation(): Promise<void> {
  const fixture = createFixture();
  const invalidatedKeys = [
    "subscription-plans:list",
    "subscription-plans:id:basic",
    "subscription-plans:id:pro",
  ];

  for (const operation of ["add", "update", "remove"] as const) {
    fixture.cache.clear();
    await warmCache(fixture.service, fixture.cache);
    const allCalls = fixture.calls.getAll;
    const idCalls = fixture.calls.getById;

    if (operation === "add") await fixture.service.add(writeData);
    if (operation === "update") await fixture.service.update("basic", writeData);
    if (operation === "remove") await fixture.service.remove("basic");

    for (const key of invalidatedKeys) assert.equal(fixture.cache.isSet(key), false);
    assert.equal(fixture.cache.get<string>("unrelated:key"), "keep");
    await fixture.service.getAll();
    await fixture.service.getById("pro");
    assert.equal(fixture.calls.getAll, allCalls + 1);
    assert.equal(fixture.calls.getById, idCalls + 1);
  }
  // Doar update publică evenimentul; add și remove golesc cache-ul direct.
  assert.deepEqual(fixture.publishedPlanIds, ["basic"]);
}

async function testFailedWritesPreserveCache(): Promise<void> {
  for (const operation of ["add", "update", "remove"] as const) {
    const fixture = createFixture();
    await warmCache(fixture.service, fixture.cache);
    const cachedList = fixture.cache.get<SubscriptionPlan[]>("subscription-plans:list");
    const cachedPlan = fixture.cache.get<SubscriptionPlan>("subscription-plans:id:pro");
    const error = new Error(`${operation} failed`);
    fixture.fail(operation, error);

    const write = operation === "add"
      ? fixture.service.add(writeData)
      : operation === "update"
        ? fixture.service.update("basic", writeData)
        : fixture.service.remove("basic");
    await assert.rejects(write, (caught: unknown) => caught === error);

    assert.strictEqual(await fixture.service.getAll(), cachedList);
    assert.strictEqual(await fixture.service.getById("pro"), cachedPlan);
    if (operation === "remove") assert.equal(fixture.records.has("basic"), true);
    assert.equal(fixture.calls.getAll, 1);
    assert.equal(fixture.calls.getById, 2);
    assert.deepEqual(fixture.publishedPlanIds, []);
  }
}

async function main(): Promise<void> {
  await testReadsAndExpiration();
  await testSuccessfulInvalidation();
  await testFailedWritesPreserveCache();
  console.log("SubscriptionPlansService cache tests passed.");
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
