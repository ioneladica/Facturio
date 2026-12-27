import type { SubscriptionPlansService } from "../services/SubscriptionPlansService";
import {
  SubscriptionPlanErrors,
  SubscriptionPlanViewModel,
  subscriptionPlanToPrismaData,
  subscriptionPlanToViewModel,
  validateSubscriptionPlan,
} from "../models/SubscriptionPlanViewModel";

export type SubscriptionPlanPostResult = {
  ok: boolean;
  errors: SubscriptionPlanErrors;
  values: SubscriptionPlanViewModel;
};

function readFormValues(formData: FormData): SubscriptionPlanViewModel {
  const readString = (name: string) =>
    String(formData.get(name) ?? "");
  // Number("") este 0, deci un câmp lipsă ar trece drept 0 la validare.
  const readNumber = (name: string) => {
    const value = readString(name).trim();
    return value === "" ? Number.NaN : Number(value);
  };

  return {
    name: readString("name"),
    description: readString("description"),
    price: readNumber("price"),
    billingPeriod: readString("billingPeriod") as SubscriptionPlanViewModel["billingPeriod"],
    invoiceLimit: readNumber("invoiceLimit"),
    isDefault: formData.get("isDefault") === "on",
    isActive: formData.get("isActive") === "on",
  };
}

export class SubscriptionPlansController {
  constructor(private readonly service: SubscriptionPlansService) {}

  async index(): Promise<SubscriptionPlanViewModel[]> {
    const plans = await this.service.getAll();
    return plans.map(subscriptionPlanToViewModel);
  }

  async details(id: string): Promise<SubscriptionPlanViewModel | null> {
    const plan = await this.service.getById(id);
    return plan ? subscriptionPlanToViewModel(plan) : null;
  }

  createGet(): SubscriptionPlanViewModel {
    return {
      name: "",
      description: "",
      price: 0,
      billingPeriod: "MONTHLY",
      invoiceLimit: 0,
      isDefault: false,
      isActive: true,
    };
  }

  async createPost(formData: FormData): Promise<SubscriptionPlanPostResult> {
    const values = readFormValues(formData);
    const errors = validateSubscriptionPlan(values);
    if (Object.keys(errors).length > 0) {
      return { ok: false, errors, values };
    }

    await this.service.add(subscriptionPlanToPrismaData(values));
    return { ok: true, errors: {}, values };
  }

  async editGet(id: string): Promise<SubscriptionPlanViewModel | null> {
    return this.details(id);
  }

  async editPost(
    id: string,
    formData: FormData,
  ): Promise<SubscriptionPlanPostResult> {
    const values = readFormValues(formData);
    const errors = validateSubscriptionPlan(values);
    if (Object.keys(errors).length > 0) {
      return { ok: false, errors, values };
    }

    await this.service.update(id, subscriptionPlanToPrismaData(values));
    return { ok: true, errors: {}, values };
  }

  async delete(id: string): Promise<void> {
    await this.service.remove(id);
  }
}
