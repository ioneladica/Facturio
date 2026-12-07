import { SubscriptionPlanAccessor } from "../accessors/SubscriptionPlanAccessor";
import { UserAccessor } from "../accessors/UserAccessor";
import { UserSubscriptionAccessor } from "../accessors/UserSubscriptionAccessor";
import { UserSubscriptionsController } from "../controllers/UserSubscriptionsController";
import { UserSubscriptionsService } from "../services/UserSubscriptionsService";

export function createUserSubscriptionsController(): UserSubscriptionsController {
  const subscriptions = new UserSubscriptionAccessor();
  const users = new UserAccessor();
  const plans = new SubscriptionPlanAccessor();
  const service = new UserSubscriptionsService(subscriptions, users, plans);

  return new UserSubscriptionsController(service, subscriptions, users, plans);
}
