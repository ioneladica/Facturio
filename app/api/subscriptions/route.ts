import { NextResponse } from "next/server";
import {
  handlePrismaError,
  ok,
} from "../../../lib/apiResponse";
import { requireAdminApi } from "../../../lib/requireAdminApi";
import { createUserSubscriptionsController } from "../../../lib/serverComposition";

export async function GET() {
  const authResponse = await requireAdminApi();
  if (authResponse) return authResponse;

  try {
    const controller = createUserSubscriptionsController();
    const subscriptions = await controller.apiIndex();
    return ok(subscriptions);
  } catch (error) {
    return handlePrismaError(error);
  }
}

export async function POST(request: Request) {
  const authResponse = await requireAdminApi();
  if (authResponse) return authResponse;

  let input: {
    userId?: string;
    planId?: string;
    status?: string;
    startDate?: string;
  };

  try {
    input = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Body-ul trebuie să fie JSON valid." },
      { status: 400 },
    );
  }

  try {
    const controller = createUserSubscriptionsController();
    const result = await controller.apiCreate(input);
    if (!result.ok) {
      return NextResponse.json(result, { status: 400 });
    }

    const subscription = result.values.id
      ? await controller.apiDetails(result.values.id)
      : null;
    return ok(subscription ?? result.values, 201);
  } catch (error) {
    return handlePrismaError(error);
  }
}
