import { NextResponse, type NextRequest } from "next/server";
import { auth } from "@/server/auth";
import { getBrandForUser } from "@/server/brands";

/** Where someone lands after signing in: their brand's dashboard, or the products they own. */
export async function GET(request: NextRequest) {
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) return NextResponse.redirect(new URL("/sign-in", request.url));
  const brand = await getBrandForUser(session.user.id);
  return NextResponse.redirect(new URL(brand ? "/dashboard" : "/owned", request.url));
}
