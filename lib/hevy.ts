import "server-only";

import {
  getStoredUser,
  updateStoredTokens,
  type StoredUser,
} from "@/lib/database";
import { decryptToken, encryptToken } from "@/lib/token-crypto";

interface OAuthConfiguration {
  tokenUrl: string;
  clientId: string;
  clientSecret: string;
}

export class HevyApiError extends Error {
  readonly upstreamStatus: number | undefined;
  readonly endpoint: string | undefined;

  constructor(
    message: string,
    readonly status: number,
    details: { upstreamStatus?: number; endpoint?: string } = {},
  ) {
    super(message);
    this.name = "HevyApiError";
    this.upstreamStatus = details.upstreamStatus;
    this.endpoint = details.endpoint;
  }
}

const refreshesInProgress = new Map<string, Promise<string>>();

function requiredEnvironmentValue(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`${name} is required`);
  }

  return value;
}

function getOAuthConfiguration(): OAuthConfiguration {
  return {
    tokenUrl: requiredEnvironmentValue("HEVY_OAUTH_TOKEN_URL"),
    clientId: requiredEnvironmentValue("HEVY_CLIENT_ID"),
    clientSecret: requiredEnvironmentValue("HEVY_CLIENT_SECRET"),
  };
}

function tokenExpiry(expiresIn: unknown): number {
  const seconds =
    typeof expiresIn === "number" && Number.isFinite(expiresIn) && expiresIn > 0
      ? expiresIn
      : 3600;

  return Date.now() + seconds * 1000;
}

function encryptedAccessToken(user: StoredUser): string {
  return decryptToken({
    ciphertext: user.access_token_ciphertext,
    iv: user.access_token_iv,
    tag: user.access_token_tag,
  });
}

function refreshUserToken(userId: string): Promise<string> {
  const currentRefresh = refreshesInProgress.get(userId);
  if (currentRefresh) {
    return currentRefresh;
  }

  const refreshPromise = (async () => {
    const user = await getStoredUser(userId);
    if (!user) {
      throw new Error("No saved Hevy credentials exist for this user");
    }

    if (user.access_expires_at > Date.now() + 30_000) {
      return encryptedAccessToken(user);
    }

    const config = getOAuthConfiguration();
    const refreshToken = decryptToken({
      ciphertext: user.refresh_token_ciphertext,
      iv: user.refresh_token_iv,
      tag: user.refresh_token_tag,
    });
    const body = new URLSearchParams({
      grant_type: "refresh_token",
      refresh_token: refreshToken,
      client_id: config.clientId,
      client_secret: config.clientSecret,
    });

    let response: Response;
    try {
      response = await fetch(config.tokenUrl, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body,
        cache: "no-store",
      });
    } catch {
      throw new HevyApiError("Unable to refresh the Hevy access token", 502);
    }

    let payload: unknown;
    try {
      payload = await response.json();
    } catch {
      throw new HevyApiError("Hevy returned an invalid token response", 502);
    }

    if (
      !response.ok ||
      typeof payload !== "object" ||
      payload === null ||
      !("access_token" in payload) ||
      typeof payload.access_token !== "string" ||
      !payload.access_token
    ) {
      throw new HevyApiError("Hevy could not refresh the access token", 502);
    }

    const refreshed = payload as {
      access_token: string;
      refresh_token?: unknown;
      expires_in?: unknown;
    };
    const rotatedRefreshToken =
      typeof refreshed.refresh_token === "string" &&
      refreshed.refresh_token.length > 0
        ? refreshed.refresh_token
        : refreshToken;

    await updateStoredTokens(
      userId,
      encryptToken(refreshed.access_token),
      encryptToken(rotatedRefreshToken),
      tokenExpiry(refreshed.expires_in),
    );

    return refreshed.access_token;
  })();

  refreshesInProgress.set(userId, refreshPromise);
  return refreshPromise.finally(() => {
    if (refreshesInProgress.get(userId) === refreshPromise) {
      refreshesInProgress.delete(userId);
    }
  });
}

async function getAccessToken(userId: string): Promise<string> {
  const user = await getStoredUser(userId);
  if (!user) {
    throw new Error("No saved Hevy credentials exist for this user");
  }

  if (user.access_expires_at > Date.now() + 30_000) {
    return encryptedAccessToken(user);
  }

  return refreshUserToken(userId);
}

export async function callHevyApi<T>(
  userId: string,
  path: string,
  init: RequestInit = {},
): Promise<T> {
  const baseUrl = requiredEnvironmentValue("HEVY_API_BASE_URL").replace(
    /\/+$/,
    "",
  );
  const url = new URL(path.replace(/^\/+/, ""), `${baseUrl}/`);
  const headers = new Headers(init.headers);
  headers.set("Authorization", `Bearer ${await getAccessToken(userId)}`);

  let response: Response;
  try {
    response = await fetch(url, {
      ...init,
      headers,
      cache: "no-store",
    });
  } catch {
    throw new HevyApiError("Unable to reach the Hevy API", 502);
  }

  if (!response.ok) {
    const apiBasePath = new URL(`${baseUrl}/`).pathname.replace(/\/+$/, "");
    const endpoint = url.pathname.startsWith(apiBasePath)
      ? url.pathname.slice(apiBasePath.length) || "/"
      : url.pathname;
    const method = (init.method ?? "GET").toUpperCase();
    throw new HevyApiError(
      `Hevy API ${method} ${endpoint} returned HTTP ${response.status}`,
      502,
      { upstreamStatus: response.status, endpoint },
    );
  }

  try {
    return (await response.json()) as T;
  } catch {
    throw new HevyApiError("Hevy returned an invalid API response", 502);
  }
}

export function hevyErrorResponse(error: unknown): Response {
  if (error instanceof HevyApiError) {
    const details = {
      error: error.message,
      ...(error.endpoint ? { endpoint: error.endpoint } : {}),
      ...(error.upstreamStatus
        ? { upstreamStatus: error.upstreamStatus }
        : {}),
    };
    return Response.json(
      details,
      { status: error.status, headers: { "Cache-Control": "no-store" } },
    );
  }

  throw error;
}
