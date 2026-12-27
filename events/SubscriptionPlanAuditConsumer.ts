import { logger } from "../lib/logger";
import type { Consumer } from "./EventPublisher";
import type { SubscriptionPlanUpdated } from "./SubscriptionPlanUpdated";

export class SubscriptionPlanAuditConsumer
  implements Consumer<SubscriptionPlanUpdated>
{
  readonly name = "subscription_plan_audit";
  readonly executionPriority = 2;

  constructor(private readonly log: Pick<typeof logger, "info"> = logger) {}

  handleEvent(eventMessage: SubscriptionPlanUpdated): void {
    this.log.info("subscription_plan.updated", {
      entity: "subscription_plan",
      entityId: eventMessage.planId,
      operation: "update",
      result: "success",
    });
  }
}
