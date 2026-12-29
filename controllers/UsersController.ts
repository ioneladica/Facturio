import type { CommandSender } from "../commands/CommandSender";
import { EMAIL_QUEUE } from "../commands/SendWelcomeEmail";
import type { SendWelcomeEmail } from "../commands/SendWelcomeEmail";
import { hashPassword } from "../lib/auth";
import { logger } from "../lib/logger";
import type { UserAccessor, UserData } from "../accessors/UserAccessor";
import {
  UserErrors,
  UserViewModel,
  userToViewModel,
  validateUser,
} from "../models/UserViewModel";

export type UserPostResult = {
  ok: boolean;
  errors: UserErrors;
  values: UserViewModel;
};

function readFormValues(formData: FormData): UserViewModel {
  const read = (name: string) => String(formData.get(name) ?? "");
  return {
    name: read("name"),
    email: read("email"),
    role: read("role") as UserViewModel["role"],
    status: read("status") as UserViewModel["status"],
    phone: read("phone"),
    address: read("address"),
    taxId: read("taxId"),
    password: read("password"),
  };
}

function toUserData(values: UserViewModel): UserData {
  return {
    name: values.name.trim(),
    email: values.email.trim().toLowerCase(),
    role: values.role,
    status: values.status,
    phone: values.phone.trim() || null,
    address: values.address.trim() || null,
    taxId: values.taxId.trim() || null,
  };
}

function withoutPassword(values: UserViewModel): UserViewModel {
  const { password: _password, ...publicValues } = values;
  return publicValues;
}

export class UsersController {
  constructor(
    private readonly accessor: UserAccessor,
    private readonly commandSender: CommandSender,
  ) {}

  async index(): Promise<UserViewModel[]> {
    const users = await this.accessor.getAll();
    return users.map(userToViewModel);
  }

  async details(id: string): Promise<UserViewModel | null> {
    const user = await this.accessor.getById(id);
    return user ? userToViewModel(user) : null;
  }

  createGet(): UserViewModel {
    return {
      name: "",
      email: "",
      role: "USER",
      status: "ACTIVE",
      phone: "",
      address: "",
      taxId: "",
      password: "",
    };
  }

  async createPost(formData: FormData): Promise<UserPostResult> {
    const values = readFormValues(formData);
    // Conturile noi sunt mereu USER; adminul este creat doar de seedPlans.ts.
    values.role ||= "USER";
    const errors = validateUser(values, { requirePassword: true });
    if (values.role === "ADMIN") {
      errors.role = "Nu se pot crea alte conturi de administrator.";
    }
    if (Object.keys(errors).length > 0) {
      return { ok: false, errors, values: withoutPassword(values) };
    }

    const created = await this.accessor.add({
      ...toUserData(values),
      passwordHash: await hashPassword(values.password ?? ""),
    });
    await this.requestWelcomeEmail({
      userId: created.id,
      name: created.name,
      email: created.email,
    });
    return { ok: true, errors: {}, values: withoutPassword(values) };
  }

  async editGet(id: string): Promise<UserViewModel | null> {
    return this.details(id);
  }

  async editPost(id: string, formData: FormData): Promise<UserPostResult> {
    const values = readFormValues(formData);
    const current = await this.accessor.getById(id);
    if (current) values.role ||= current.role as UserViewModel["role"];

    const errors = validateUser(values);
    if (current && values.role !== current.role) {
      errors.role = "Rolul unui cont nu poate fi modificat.";
    }
    if (current?.role === "ADMIN" && values.status !== "ACTIVE") {
      errors.status = "Contul de administrator nu poate fi dezactivat.";
    }
    if (Object.keys(errors).length > 0) {
      return { ok: false, errors, values: withoutPassword(values) };
    }

    const data = toUserData(values);
    if (values.password) {
      data.passwordHash = await hashPassword(values.password);
    }
    await this.accessor.update(id, data);
    return { ok: true, errors: {}, values: withoutPassword(values) };
  }

  async delete(id: string): Promise<{ deleted: boolean; count: number }> {
    const result = await this.accessor.remove(id);
    return {
      deleted: result.count > 0,
      count: result.count,
    };
  }

  // Utilizatorul este deja salvat, deci o problemă cu RabbitMQ doar se loghează.
  private async requestWelcomeEmail(command: SendWelcomeEmail): Promise<void> {
    try {
      await this.commandSender.send(EMAIL_QUEUE, command);
    } catch (error) {
      logger.error("user.welcome_email_not_queued", {
        entity: "user",
        entityId: command.userId,
        result: "failure",
        errorName: error instanceof Error ? error.name : "UnknownError",
      });
    }
  }
}
