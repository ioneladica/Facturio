import assert from "node:assert/strict";
import type { UserAccessor } from "../accessors/UserAccessor";
import type { CommandSender } from "../commands/CommandSender";
import { EMAIL_QUEUE } from "../commands/SendWelcomeEmail";
import { UsersController } from "../controllers/UsersController";

type FailingPart = "save" | "queue";

function createFixture(failing?: FailingPart) {
  const steps: string[] = [];
  const sent: { queue: string; command: object }[] = [];
  const accessor = {
    add: async () => {
      if (failing === "save") throw new Error("save failed");
      steps.push("save");
      return { id: "new-user", name: "Ana", email: "ana@example.com" };
    },
  } as unknown as UserAccessor;
  const commandSender = {
    send: async (queue: string, command: object) => {
      if (failing === "queue") throw new Error("broker unavailable");
      steps.push("send");
      sent.push({ queue, command });
    },
  } as unknown as CommandSender;

  return {
    controller: new UsersController(accessor, commandSender),
    steps,
    sent,
  };
}

function userForm(email = "ana@example.com"): FormData {
  const formData = new FormData();
  formData.set("name", "Ana");
  formData.set("email", email);
  formData.set("status", "ACTIVE");
  formData.set("password", "parola-de-test-123");
  return formData;
}

async function testCommandSentAfterSave(): Promise<void> {
  const { controller, steps, sent } = createFixture();
  const result = await controller.createPost(userForm());

  assert.equal(result.ok, true);
  assert.deepEqual(steps, ["save", "send"]);
  // deepEqual verifică și că parola nu ajunge în mesaj.
  assert.deepEqual(sent, [
    {
      queue: EMAIL_QUEUE,
      command: { userId: "new-user", name: "Ana", email: "ana@example.com" },
    },
  ]);
  console.log("User saved first, then command sent without password");
}

async function testBrokerFailureKeepsUser(): Promise<void> {
  const { controller, steps } = createFixture("queue");
  const result = await controller.createPost(userForm());

  assert.equal(result.ok, true);
  assert.deepEqual(steps, ["save"]);
  console.log("Unavailable broker: user still created");
}

async function testNoCommandWithoutUser(): Promise<void> {
  const failedSave = createFixture("save");
  await assert.rejects(failedSave.controller.createPost(userForm()));
  assert.equal(failedSave.sent.length, 0);

  const invalid = createFixture();
  const result = await invalid.controller.createPost(userForm("invalid"));
  assert.equal(result.ok, false);
  assert.deepEqual(invalid.steps, []);
  console.log("Failed save or invalid data: no command sent");
}

async function main(): Promise<void> {
  await testCommandSentAfterSave();
  await testBrokerFailureKeepsUser();
  await testNoCommandWithoutUser();
  console.log("UsersController tests passed.");
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
