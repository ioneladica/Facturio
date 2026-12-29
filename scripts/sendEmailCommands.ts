import { CommandSender } from "../commands/CommandSender";
import { EMAIL_QUEUE } from "../commands/SendWelcomeEmail";
import type { SendWelcomeEmail } from "../commands/SendWelcomeEmail";
import { rabbitMq } from "../lib/rabbitMq";

const COMMAND_COUNT = 6;

async function main(): Promise<void> {
  const sender = new CommandSender(rabbitMq);
  try {
    if (process.argv.includes("--invalid")) {
      // Fără email, ca Workerul să o respingă și să ajungă în DLQ.
      await sender.send(EMAIL_QUEUE, { userId: "test-invalid", name: "Test" });
      console.log("Trimisă o comandă fără email.");
      return;
    }

    for (let number = 1; number <= COMMAND_COUNT; number++) {
      const command: SendWelcomeEmail = {
        userId: `test-${number}`,
        name: `Test ${number}`,
        email: `test${number}@example.com`,
      };
      await sender.send(EMAIL_QUEUE, command);
    }
    console.log(`Trimise ${COMMAND_COUNT} comenzi.`);
  } finally {
    await rabbitMq.close();
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
