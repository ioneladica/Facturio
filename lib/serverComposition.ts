import { SubscriptionPlanAccessor } from "../accessors/SubscriptionPlanAccessor";
import { CreditPackAccessor } from "../accessors/CreditPackAccessor";
import { UserAccessor } from "../accessors/UserAccessor";
import { UserSubscriptionAccessor } from "../accessors/UserSubscriptionAccessor";
import { CreditPacksController } from "../controllers/CreditPacksController";
import { SubscriptionPlansController } from "../controllers/SubscriptionPlansController";
import { UserSubscriptionsController } from "../controllers/UserSubscriptionsController";
import { memoryCache } from "./memoryCache";
import { CreditPacksService } from "../services/CreditPacksService";
import { SubscriptionPlansService } from "../services/SubscriptionPlansService";
import { UserSubscriptionsService } from "../services/UserSubscriptionsService";

export function createCreditPacksController(): CreditPacksController {
  const accessor = new CreditPackAccessor();
  const service = new CreditPacksService(accessor, memoryCache);
  return new CreditPacksController(service);
}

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
