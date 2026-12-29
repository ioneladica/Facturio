export const PLAN_EVENTS_EXCHANGE = "events.subscription-plans";

// Un fapt deja petrecut, de aceea numele este la trecut.
// Conține doar id-ul: consumatorii nu au nevoie de restul planului.
export class SubscriptionPlanUpdated {
  constructor(readonly planId: string) {}
}
