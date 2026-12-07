import type { SubscriptionPlanAccessor } from "../accessors/SubscriptionPlanAccessor";
import type { UserAccessor } from "../accessors/UserAccessor";
import type { UserSubscriptionAccessor } from "../accessors/UserSubscriptionAccessor";
import {
  calculateSubscriptionEndDate,
  userSubscriptionToPrismaData,
  validateUserSubscription,
} from "../models/UserSubscriptionViewModel";
import type {
  UserSubscriptionErrors,
  UserSubscriptionViewModel,
} from "../models/UserSubscriptionViewModel";

export type UserSubscriptionPostResult = {
  ok: boolean;
  errors: UserSubscriptionErrors;
  values: UserSubscriptionViewModel;
};

export class UserSubscriptionsService {
  constructor(
    private readonly accessor: UserSubscriptionAccessor,
    private readonly users: UserAccessor,
    private readonly plans: SubscriptionPlanAccessor,
  ) {}

  async save(
    values: UserSubscriptionViewModel,
    id?: string,
  ): Promise<UserSubscriptionPostResult> {
    const [user, plan] = await Promise.all([
      values.userId ? this.users.getById(values.userId) : null,
      values.planId ? this.plans.getById(values.planId) : null,
    ]);

    if (plan && values.startDate && !Number.isNaN(Date.parse(values.startDate))) {
      values.endDate = calculateSubscriptionEndDate(
        values.startDate,
        plan.billingPeriod,
      );
    }

    const errors = validateUserSubscription(values);
    if (values.userId && !user) {
      errors.userId = "Utilizatorul nu a fost găsit.";
    }
    if (values.planId && !plan) {
      errors.planId = "Planul nu a fost găsit.";
    }
    if (Object.keys(errors).length > 0) return { ok: false, errors, values };

    if (id) {
      await this.accessor.update(id, userSubscriptionToPrismaData(values));
      values.id = id;
    } else {
      const created = await this.accessor.add(userSubscriptionToPrismaData(values));
      values.id = created.id;
    }
    return { ok: true, errors: {}, values };
  }
}
