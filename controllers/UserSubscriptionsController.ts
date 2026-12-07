import type { UserAccessor } from "../accessors/UserAccessor";
import type { SubscriptionPlanAccessor } from "../accessors/SubscriptionPlanAccessor";
import type { UserSubscriptionAccessor } from "../accessors/UserSubscriptionAccessor";
import {
  userSubscriptionToViewModel,
} from "../models/UserSubscriptionViewModel";
import type {
  UserSubscriptionViewModel,
} from "../models/UserSubscriptionViewModel";
import type {
  UserSubscriptionPostResult as ServicePostResult,
  UserSubscriptionsService,
} from "../services/UserSubscriptionsService";

export type UserSubscriptionPostResult = ServicePostResult;

function readFormValues(formData: FormData): UserSubscriptionViewModel {
  const read = (name: string) => String(formData.get(name) ?? "");
  return {
    userId: read("userId"),
    userName: "",
    planId: read("planId"),
    planName: "",
    status: read("status") as UserSubscriptionViewModel["status"],
    startDate: read("startDate"),
    endDate: read("endDate"),
  };
}

export class UserSubscriptionsController {
  constructor(
    private readonly service: UserSubscriptionsService,
    private readonly accessor: UserSubscriptionAccessor,
    private readonly users: UserAccessor,
    private readonly plans: SubscriptionPlanAccessor,
  ) {}

  async index(): Promise<UserSubscriptionViewModel[]> {
    const subscriptions = await this.accessor.getAll();
    return subscriptions.map(userSubscriptionToViewModel);
  }

  async details(id: string): Promise<UserSubscriptionViewModel | null> {
    const subscription = await this.accessor.getById(id);
    return subscription ? userSubscriptionToViewModel(subscription) : null;
  }

  async apiIndex(): Promise<UserSubscriptionViewModel[]> {
    return this.index();
  }

  async apiDetails(id: string): Promise<UserSubscriptionViewModel | null> {
    return this.details(id);
  }

  async apiCreate(input: {
    userId?: string;
    planId?: string;
    status?: string;
    startDate?: string;
  }): Promise<UserSubscriptionPostResult> {
    const formData = new FormData();
    formData.set("userId", input.userId ?? "");
    formData.set("planId", input.planId ?? "");
    formData.set("status", input.status ?? "");
    formData.set("startDate", input.startDate ?? "");
    return this.createPost(formData);
  }

  async apiUpdate(
    id: string,
    input: {
      userId?: string;
      planId?: string;
      status?: string;
      startDate?: string;
    },
  ): Promise<UserSubscriptionPostResult> {
    const formData = new FormData();
    formData.set("userId", input.userId ?? "");
    formData.set("planId", input.planId ?? "");
    formData.set("status", input.status ?? "");
    formData.set("startDate", input.startDate ?? "");
    return this.editPost(id, formData);
  }

  async createGet() {
    const [users, plans] = await Promise.all([
      this.users.getAll(),
      this.plans.getAll(),
    ]);
    return { users, plans };
  }

  async createPost(formData: FormData): Promise<UserSubscriptionPostResult> {
    return this.savePost(formData);
  }

  async editPost(
    id: string,
    formData: FormData,
  ): Promise<UserSubscriptionPostResult> {
    return this.savePost(formData, id);
  }

  private async savePost(
    formData: FormData,
    id?: string,
  ): Promise<UserSubscriptionPostResult> {
    return this.service.save(readFormValues(formData), id);
  }

  async delete(id: string): Promise<void> {
    await this.accessor.remove(id);
  }
}
