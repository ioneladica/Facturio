import { SubscriptionPlanAccessor } from "../accessors/SubscriptionPlanAccessor";
import { UserAccessor } from "../accessors/UserAccessor";
import { UserSubscriptionAccessor } from "../accessors/UserSubscriptionAccessor";
import { SubscriptionPlansController } from "../controllers/SubscriptionPlansController";
import { UserSubscriptionsController } from "../controllers/UserSubscriptionsController";
import { memoryCache } from "./memoryCache";
import { SubscriptionPlansService } from "../services/SubscriptionPlansService";
import { UserSubscriptionsService } from "../services/UserSubscriptionsService";

export function createSubscriptionPlansController(): SubscriptionPlansController {
  const accessor = new SubscriptionPlanAccessor();
  const service = new SubscriptionPlansService(accessor, memoryCache);
  return new SubscriptionPlansController(service);
}

export function createUserSubscriptionsController(): UserSubscriptionsController {
  const subscriptions = new UserSubscriptionAccessor();
  const users = new UserAccessor();
  const plans = new SubscriptionPlanAccessor();
  const service = new UserSubscriptionsService(subscriptions, users, plans);

  return new UserSubscriptionsController(service, subscriptions, users, plans);
}
