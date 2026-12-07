import assert from "node:assert/strict";
import { MemoryCache } from "../lib/memoryCache";

let currentTime = 1_000;
const cache = new MemoryCache(60_000, () => currentTime);

assert.equal(cache.get("missing"), undefined);
assert.equal(cache.isSet("missing"), false);

cache.set("value", { count: 1 });
assert.deepEqual(cache.get<{ count: number }>("value"), { count: 1 });
assert.equal(cache.isSet("value"), true);

cache.set("expires", "short-lived", 100);
assert.equal(cache.get<string>("expires"), "short-lived");
currentTime += 100;
assert.equal(cache.get("expires"), undefined);
assert.equal(cache.isSet("expires"), false);

let defaultTtlTime = 5_000;
const defaultTtlCache = new MemoryCache(undefined, () => defaultTtlTime);
defaultTtlCache.set("default-ttl", "valid");
defaultTtlTime += 59_999;
assert.equal(defaultTtlCache.get<string>("default-ttl"), "valid");
defaultTtlTime += 1;
assert.equal(defaultTtlCache.get("default-ttl"), undefined);

cache.set("remove-me", 1);
cache.set("keep-me", 2);
cache.remove("remove-me");
assert.equal(cache.get("remove-me"), undefined);
assert.equal(cache.get<number>("keep-me"), 2);

cache.set("plans:list", [1]);
cache.set("plans:item:1", { id: 1 });
cache.set("credit-packs:list", [2]);
cache.removeByPattern("plans:");
assert.equal(cache.get("plans:list"), undefined);
assert.equal(cache.get("plans:item:1"), undefined);
assert.deepEqual(cache.get<number[]>("credit-packs:list"), [2]);

cache.set("first", "one");
cache.set("second", "two");
assert.equal(cache.get<string>("first"), "one");
assert.equal(cache.get<string>("second"), "two");

assert.throws(() => cache.set("undefined", undefined), TypeError);

cache.clear();
assert.equal(cache.isSet("first"), false);
assert.equal(cache.isSet("second"), false);
assert.equal(cache.isSet("credit-packs:list"), false);

console.log("MemoryCache tests passed.");
