import { SubscriptionPlanAccessor } from "../accessors/SubscriptionPlanAccessor";
import { CreditPackAccessor } from "../accessors/CreditPackAccessor";
import { UserAccessor } from "../accessors/UserAccessor";
import { UserSubscriptionAccessor } from "../accessors/UserSubscriptionAccessor";
import { CreditPacksController } from "../controllers/CreditPacksController";
import { SubscriptionPlansController } from "../controllers/SubscriptionPlansController";
import { UserSubscriptionsController } from "../controllers/UserSubscriptionsController";
import { ConsumerService, EventPublisher } from "../events/EventPublisher";
import { SubscriptionPlanAuditConsumer } from "../events/SubscriptionPlanAuditConsumer";
import { SubscriptionPlanCacheConsumer } from "../events/SubscriptionPlanCacheConsumer";
import { SubscriptionPlanUpdated } from "../events/SubscriptionPlanUpdated";
import { memoryCache } from "./memoryCache";
import { CreditPacksService } from "../services/CreditPacksService";
import { SubscriptionPlansService } from "../services/SubscriptionPlansService";
import { UserSubscriptionsService } from "../services/UserSubscriptionsService";

const consumerService = new ConsumerService();
consumerService.register(
  SubscriptionPlanUpdated,
  new SubscriptionPlanCacheConsumer(memoryCache),
);
consumerService.register(
  SubscriptionPlanUpdated,
  new SubscriptionPlanAuditConsumer(),
);
const eventPublisher = new EventPublisher(consumerService);

export function createCreditPacksController(): CreditPacksController {
  const accessor = new CreditPackAccessor();
  const service = new CreditPacksService(accessor, memoryCache);
  return new CreditPacksController(service);
}

export function createSubscriptionPlansController(): SubscriptionPlansController {
  const accessor = new SubscriptionPlanAccessor();
  const service = new SubscriptionPlansService(
    accessor,
    memoryCache,
    eventPublisher,
  );
  return new SubscriptionPlansController(service);
}

export function createUserSubscriptionsController(): UserSubscriptionsController {
  const subscriptions = new UserSubscriptionAccessor();
  const users = new UserAccessor();
  const plans = new SubscriptionPlanAccessor();
  const service = new UserSubscriptionsService(subscriptions, users, plans);

  return new UserSubscriptionsController(service, subscriptions, users, plans);
}
