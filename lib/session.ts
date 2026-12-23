import "server-only";

import { cookies } from "next/headers";
import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import {
  createStoredSession,
  deleteStoredSession,
  getSessionUserId,
} from "@/lib/database";

export const SESSION_COOKIE_NAME = "hevy_session";
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 30;

function getSessionSecret(): string {
  const secret = process.env.SESSION_SECRET;
  if (!secret) {
    throw new Error("SESSION_SECRET is required");
  }

  return secret;
}

function hashSessionToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

function signSessionToken(token: string): string {
  return createHmac("sha256", getSessionSecret())
    .update(token)
    .digest("base64url");
}

function parseValidSessionToken(
  cookieValue: string | undefined,
): string | null {
  if (!cookieValue) {
    return null;
  }

  const parts = cookieValue.split(".");
  if (parts.length !== 2) {
    return null;
  }

  const [token, signature] = parts;
  if (!/^[\w-]+$/.test(token) || !/^[\w-]+$/.test(signature)) {
    return null;
  }

  const expected = Buffer.from(signSessionToken(token), "base64url");
  const provided = Buffer.from(signature, "base64url");
  if (
    expected.length !== provided.length ||
    !timingSafeEqual(expected, provided)
  ) {
    return null;
  }

  return token;
}

export async function createSession(userId: string): Promise<void> {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = Date.now() + SESSION_TTL_SECONDS * 1000;
  await createStoredSession(hashSessionToken(token), userId, expiresAt);

  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, `${token}.${signSessionToken(token)}`, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
    expires: new Date(expiresAt),
  });
}

export async function getSessionUserIdOrNull(): Promise<string | null> {
  const cookieStore = await cookies();
  const token = parseValidSessionToken(
    cookieStore.get(SESSION_COOKIE_NAME)?.value,
  );
  if (!token) {
    return null;
  }

  return getSessionUserId(hashSessionToken(token), Date.now());
}

export async function clearSession(): Promise<void> {
  const cookieStore = await cookies();
  const token = parseValidSessionToken(
    cookieStore.get(SESSION_COOKIE_NAME)?.value,
  );
  if (token) {
    await deleteStoredSession(hashSessionToken(token));
  }

  cookieStore.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
    expires: new Date(0),
  });
}
