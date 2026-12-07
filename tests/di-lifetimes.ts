import assert from "node:assert/strict";
import { createUserSubscriptionsController } from "../lib/serverComposition";
import type { UserSubscriptionsController } from "../controllers/UserSubscriptionsController";

type Lifetime = "singleton" | "scoped" | "transient";
type Scope = {
  instances: Map<string, UserSubscriptionsController>;
};

class TestResolver {
  private singleton: UserSubscriptionsController | undefined;

  constructor(
    private readonly lifetime: Lifetime,
    private readonly createController: () => UserSubscriptionsController,
  ) {}

  createScope(): Scope {
    return { instances: new Map() };
  }

  resolve(scope: Scope): UserSubscriptionsController {
    if (this.lifetime === "singleton") {
      this.singleton ??= this.createController();
      return this.singleton;
    }

    if (this.lifetime === "scoped") {
      let controller = scope.instances.get("UserSubscriptionsController");
      if (!controller) {
        controller = this.createController();
        scope.instances.set("UserSubscriptionsController", controller);
      }
      return controller;
    }

    return this.createController();
  }
}

function demonstrate(lifetime: Lifetime): void {
  const resolver = new TestResolver(
    lifetime,
    createUserSubscriptionsController,
  );
  const firstScope = resolver.createScope();
  const secondScope = resolver.createScope();

  const first = resolver.resolve(firstScope);
  const repeated = resolver.resolve(firstScope);
  const otherScope = resolver.resolve(secondScope);
  const sameWithinScope = first === repeated;
  const sameAcrossScopes = first === otherScope;

  if (lifetime === "singleton") {
    assert.strictEqual(first, repeated);
    assert.strictEqual(first, otherScope);
  } else if (lifetime === "scoped") {
    assert.strictEqual(first, repeated);
    assert.notStrictEqual(first, otherScope);
  } else {
    assert.notStrictEqual(first, repeated);
    assert.notStrictEqual(first, otherScope);
  }

  console.log(`Lifetime: ${lifetime}`);
  console.log(`Same instance within one scope: ${sameWithinScope}`);
  console.log(`Same instance across scopes: ${sameAcrossScopes}`);
  console.log("PASS");
}

const lifetimes: Lifetime[] = ["singleton", "scoped", "transient"];
const selected = process.argv[2];

if (selected === undefined) {
  for (const lifetime of lifetimes) demonstrate(lifetime);
} else if (lifetimes.includes(selected as Lifetime)) {
  demonstrate(selected as Lifetime);
} else {
  throw new Error(
    `Unknown lifetime "${selected}". Choose singleton, scoped, or transient.`,
  );
}

console.log(
  "Scopes are explicit test objects. Singleton identity is limited to this test resolver instance, not all Next.js processes.",
);
