import { cookies } from "next/headers";
import { timingSafeEqual } from "node:crypto";
import { createSession } from "@/lib/session";
import { saveUser } from "@/lib/database";
import { encryptToken } from "@/lib/token-crypto";
import {
  parseHevyProfileResponse,
  parseOAuthTokenResponse,
} from "@/lib/hevy-oauth";

export const runtime = "nodejs";

const STATE_COOKIE = "hevy_oauth_state";

function requiredEnvironmentValue(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`${name} is required`);
  }

  return value;
}

function matchesState(queryState: string, cookieState: string): boolean {
  const query = Buffer.from(queryState);
  const cookie = Buffer.from(cookieState);
  return query.length === cookie.length && timingSafeEqual(query, cookie);
}

function redirectToApp(query: string): Response {
  const appUrl = new URL(requiredEnvironmentValue("APP_URL"));
  appUrl.search = query;
  appUrl.hash = "";
  return Response.redirect(appUrl, 303);
}

export async function GET(request: Request): Promise<Response> {
  const requestUrl = new URL(request.url);
  const cookieStore = await cookies();
  const storedState = cookieStore.get(STATE_COOKIE)?.value;
  cookieStore.set(STATE_COOKIE, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
    expires: new Date(0),
  });

  if (requestUrl.searchParams.has("error")) {
    return redirectToApp("?auth=cancelled");
  }

  const queryState = requestUrl.searchParams.get("state");
  if (!storedState || !queryState || !matchesState(queryState, storedState)) {
    return Response.json({ error: "Invalid OAuth state" }, { status: 400 });
  }

  const code = requestUrl.searchParams.get("code");
  if (!code) {
    return Response.json({ error: "Missing authorization code" }, { status: 400 });
  }

  const tokenEncryptionKey = process.env.TOKEN_ENCRYPTION_KEY;
  if (!tokenEncryptionKey || !/^[\da-fA-F]{64}$/.test(tokenEncryptionKey)) {
    throw new Error("TOKEN_ENCRYPTION_KEY must be a 32-byte hex string");
  }

  const tokenUrl = requiredEnvironmentValue("HEVY_OAUTH_TOKEN_URL");
  const clientId = requiredEnvironmentValue("HEVY_CLIENT_ID");
  const clientSecret = requiredEnvironmentValue("HEVY_CLIENT_SECRET");
  const body = new URLSearchParams({
    grant_type: "authorization_code",
    code,
    client_id: clientId,
    client_secret: clientSecret,
  });

  let tokenResponse: Response;
  try {
    tokenResponse = await fetch(tokenUrl, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body,
      cache: "no-store",
    });
  } catch {
    return Response.json(
      { error: "Unable to exchange the Hevy authorization code" },
      { status: 502 },
    );
  }

  let tokenPayload: unknown;
  try {
    tokenPayload = await tokenResponse.json();
  } catch {
    return Response.json(
      { error: "Hevy returned an invalid token response" },
      { status: 502 },
    );
  }

  if (!tokenResponse.ok) {
    const errorCode =
      typeof tokenPayload === "object" &&
      tokenPayload !== null &&
      "error" in tokenPayload &&
      typeof tokenPayload.error === "string"
        ? tokenPayload.error
        : null;
    const error =
      errorCode === "invalid_client"
        ? "Hevy rejected the client credentials"
        : errorCode === "invalid_grant"
          ? "The authorization code expired or was already used; start login again"
          : "Hevy rejected the authorization code exchange";

    return Response.json(
      { error, ...(errorCode ? { code: errorCode } : {}) },
      { status: 502 },
    );
  }

  const tokenData = parseOAuthTokenResponse(tokenPayload);
  if (!tokenData) {
    return Response.json(
      { error: "Hevy returned an incomplete OAuth token response" },
      { status: 502 },
    );
  }

  let userId = tokenData.userId;
  let username = tokenData.username;
  let profilePic = tokenData.profilePic;

  if (!userId || !username) {
    const apiBaseUrl = requiredEnvironmentValue("HEVY_API_BASE_URL").replace(
      /\/+$/,
      "",
    );
    let profileResponse: Response;
    try {
      profileResponse = await fetch(new URL("user/info", `${apiBaseUrl}/`), {
        headers: { Authorization: `Bearer ${tokenData.accessToken}` },
        cache: "no-store",
      });
    } catch {
      return Response.json(
        { error: "Unable to load the Hevy user profile" },
        { status: 502 },
      );
    }

    if (!profileResponse.ok) {
      return Response.json(
        { error: "Hevy rejected the user profile request" },
        { status: 502 },
      );
    }

    let profilePayload: unknown;
    try {
      profilePayload = await profileResponse.json();
    } catch {
      return Response.json(
        { error: "Hevy returned an invalid user profile" },
        { status: 502 },
      );
    }

    const profile = parseHevyProfileResponse(profilePayload);
    if (!profile) {
      return Response.json(
        { error: "Hevy returned an incomplete user profile" },
        { status: 502 },
      );
    }

    userId ??= profile.userId;
    username ??= profile.username;
    profilePic ??= profile.profilePic;
  }

  if (!userId || !username) {
    return Response.json(
      { error: "Hevy did not provide the required user profile" },
      { status: 502 },
    );
  }

  const accessToken = encryptToken(tokenData.accessToken);
  const refreshToken = encryptToken(tokenData.refreshToken);
  await saveUser({
    userId,
    username,
    profilePic,
    accessToken,
    refreshToken,
    accessExpiresAt: Date.now() + 3600 * 1000,
  });
  await createSession(userId);

  return redirectToApp("");
}
