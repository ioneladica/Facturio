// Next.js apelează register() o singură dată, la pornirea fiecărei instanțe.
export async function register(): Promise<void> {
  // amqplib are nevoie de Node.js, nu merge în Edge Runtime.
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { createPlanEventsSubscriber } = await import(
      "./lib/serverComposition"
    );
    await createPlanEventsSubscriber().start();
  }
}
