import { cookies } from "next/headers";
import { randomBytes } from "node:crypto";

export const runtime = "nodejs";

const STATE_COOKIE = "hevy_oauth_state";
const STATE_TTL_SECONDS = 10 * 60;

function requiredEnvironmentValue(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`${name} is required`);
  }

  return value;
}

export async function GET(): Promise<Response> {
  const state = randomBytes(32).toString("base64url");
  const authorizeUrl = new URL(
    requiredEnvironmentValue("HEVY_OAUTH_AUTHORIZE_URL"),
  );
  authorizeUrl.search = "";
  authorizeUrl.searchParams.set(
    "client_id",
    requiredEnvironmentValue("HEVY_CLIENT_ID"),
  );
  authorizeUrl.searchParams.set(
    "redirect_uri",
    requiredEnvironmentValue("HEVY_REDIRECT_URI"),
  );
  authorizeUrl.searchParams.set("state", state);

  const cookieStore = await cookies();
  cookieStore.set(STATE_COOKIE, state, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: STATE_TTL_SECONDS,
  });

  return Response.redirect(authorizeUrl);
}
