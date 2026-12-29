import { SubscriptionPlanAccessor } from "../accessors/SubscriptionPlanAccessor";
import { CreditPackAccessor } from "../accessors/CreditPackAccessor";
import { UserAccessor } from "../accessors/UserAccessor";
import { UserSubscriptionAccessor } from "../accessors/UserSubscriptionAccessor";
import { CommandSender } from "../commands/CommandSender";
import { CreditPacksController } from "../controllers/CreditPacksController";
import { SubscriptionPlansController } from "../controllers/SubscriptionPlansController";
import { UserSubscriptionsController } from "../controllers/UserSubscriptionsController";
import { UsersController } from "../controllers/UsersController";
import { ConsumerService, EventPublisher } from "../events/EventPublisher";
import { PlanEventsSubscriber } from "../events/PlanEventsSubscriber";
import { SubscriptionPlanAuditConsumer } from "../events/SubscriptionPlanAuditConsumer";
import { SubscriptionPlanCacheConsumer } from "../events/SubscriptionPlanCacheConsumer";
import { SubscriptionPlanUpdated } from "../events/SubscriptionPlanUpdated";
import { SubscriptionPlanUpdatedForwarder } from "../events/SubscriptionPlanUpdatedForwarder";
import { memoryCache } from "./memoryCache";
import { rabbitMq } from "./rabbitMq";
import { CreditPacksService } from "../services/CreditPacksService";
import { SubscriptionPlansService } from "../services/SubscriptionPlansService";
import { UserSubscriptionsService } from "../services/UserSubscriptionsService";

const consumerService = new ConsumerService();
consumerService.register(
  SubscriptionPlanUpdated,
  new SubscriptionPlanUpdatedForwarder(rabbitMq),
);
consumerService.register(
  SubscriptionPlanUpdated,
  new SubscriptionPlanAuditConsumer(),
);
const eventPublisher = new EventPublisher(consumerService);
const commandSender = new CommandSender(rabbitMq);

// Cache-ul planurilor modificate se golește doar când vine evenimentul de la
// RabbitMQ, la fel în toate instanțele.
export function createPlanEventsSubscriber(): PlanEventsSubscriber {
  return new PlanEventsSubscriber(
    rabbitMq,
    new SubscriptionPlanCacheConsumer(memoryCache),
  );
}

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

export function createUsersController(): UsersController {
  return new UsersController(new UserAccessor(), commandSender);
}

export function createUserSubscriptionsController(): UserSubscriptionsController {
  const subscriptions = new UserSubscriptionAccessor();
  const users = new UserAccessor();
  const plans = new SubscriptionPlanAccessor();
  const service = new UserSubscriptionsService(subscriptions, users, plans);

  return new UserSubscriptionsController(service, subscriptions, users, plans);
}
