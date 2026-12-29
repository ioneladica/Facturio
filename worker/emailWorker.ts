import type { ConsumeMessage } from "amqplib";
import { EMAIL_QUEUE } from "../commands/SendWelcomeEmail";
import type { SendWelcomeEmail } from "../commands/SendWelcomeEmail";
import { assertCommandQueue, rabbitMq } from "../lib/rabbitMq";

const EMAIL_DURATION_MS = 2_000;

function print(text: string): void {
  // PID-ul diferă la fiecare Worker pornit, deci vedem cine ce a procesat.
  console.log(`[Worker ${process.pid}] ${text}`);
}

function parseCommand(message: ConsumeMessage): SendWelcomeEmail {
  const command = JSON.parse(message.content.toString()) as
    | Partial<SendWelcomeEmail>
    | null;
  if (!command?.userId || !command.name || !command.email) {
    throw new Error("comanda nu are userId, name sau email");
  }
  return {
    userId: command.userId,
    name: command.name,
    email: command.email,
  };
}

async function sendWelcomeEmail(command: SendWelcomeEmail): Promise<void> {
  // Simulează trimiterea; nu pleacă niciun email real.
  await new Promise((resolve) => setTimeout(resolve, EMAIL_DURATION_MS));
  print(`Email de bun venit trimis către ${command.name} <${command.email}>`);
}

async function main(): Promise<void> {
  const connection = await rabbitMq.get();
  const channel = await connection.createChannel();
  channel.on("error", (error) => print(`Eroare de canal: ${error.message}`));
  // Se închide și când pică toată conexiunea, de exemplu la oprirea RabbitMQ.
  channel.on("close", () => {
    print("Legătura cu RabbitMQ s-a închis. Repornește Workerul.");
    process.exit(1);
  });

  await assertCommandQueue(channel, EMAIL_QUEUE);
  // Un singur mesaj odată: nu primește altul până nu îl termină pe acesta.
  await channel.prefetch(1);

  const handleMessage = async (message: ConsumeMessage): Promise<void> => {
    const retry = message.fields.redelivered ? " (livrat din nou)" : "";
    try {
      const command = parseCommand(message);
      print(`Procesez comanda pentru ${command.userId}${retry}`);
      await sendWelcomeEmail(command);
    } catch (error) {
      const reason = error instanceof Error ? error.message : "necunoscut";
      print(`Mesaj respins, mutat în DLQ: ${reason}`);
      // requeue: false, altfel mesajul stricat s-ar întoarce la nesfârșit.
      channel.nack(message, false, false);
      return;
    }
    // Confirmăm abia după procesare. Dacă Workerul se oprește înainte,
    // RabbitMQ dă mesajul altui Worker.
    channel.ack(message);
  };

  print("Pornit. Apasă Ctrl+C pentru oprire.");
  await channel.consume(
    EMAIL_QUEUE,
    (message) => {
      if (message) void handleMessage(message);
    },
    { noAck: false },
  );
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
