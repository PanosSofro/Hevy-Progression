export interface HevyOAuthTokens {
  accessToken: string;
  refreshToken: string;
  userId: string | null;
  username: string | null;
  profilePic: string | null;
}

export interface HevyProfile {
  userId: string;
  username: string;
  profilePic: string | null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function stringId(value: unknown): string | null {
  if (typeof value === "string" && value.length > 0) {
    return value;
  }
  if (typeof value === "number" && Number.isFinite(value)) {
    return String(value);
  }

  return null;
}

export function parseOAuthTokenResponse(
  payload: unknown,
): HevyOAuthTokens | null {
  if (!isRecord(payload)) {
    return null;
  }

  if (
    typeof payload.access_token !== "string" ||
    !payload.access_token ||
    typeof payload.refresh_token !== "string" ||
    !payload.refresh_token
  ) {
    return null;
  }

  return {
    accessToken: payload.access_token,
    refreshToken: payload.refresh_token,
    userId: stringId(payload.user_id),
    username:
      typeof payload.username === "string" && payload.username
        ? payload.username
        : null,
    profilePic:
      typeof payload.profile_pic === "string" ? payload.profile_pic : null,
  };
}

export function parseHevyProfileResponse(
  payload: unknown,
): HevyProfile | null {
  if (!isRecord(payload)) {
    return null;
  }

  const profile = isRecord(payload.data)
    ? payload.data
    : isRecord(payload.user)
      ? payload.user
      : payload;
  const userId = stringId(profile.user_id) ?? stringId(profile.id);
  const username =
    typeof profile.username === "string"
      ? profile.username
      : typeof profile.name === "string"
        ? profile.name
        : null;
  if (!username || !userId) {
    return null;
  }

  return {
    userId,
    username,
    profilePic:
      typeof profile.profile_pic === "string" ? profile.profile_pic : null,
  };
}
