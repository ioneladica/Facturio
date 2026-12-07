import { UserAccessor } from "../accessors/UserAccessor";
import { SubscriptionPlanAccessor } from "../accessors/SubscriptionPlanAccessor";
import { UserSubscriptionAccessor } from "../accessors/UserSubscriptionAccessor";
import {
  userSubscriptionToViewModel,
} from "../models/UserSubscriptionViewModel";
import type {
  UserSubscriptionViewModel,
} from "../models/UserSubscriptionViewModel";
import { UserSubscriptionsService } from "../services/UserSubscriptionsService";
import type { UserSubscriptionPostResult as ServicePostResult } from "../services/UserSubscriptionsService";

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
  private readonly accessor = new UserSubscriptionAccessor();
  private readonly users = new UserAccessor();
  private readonly plans = new SubscriptionPlanAccessor();
  private readonly service = new UserSubscriptionsService(
    this.accessor,
    this.users,
    this.plans,
  );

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
