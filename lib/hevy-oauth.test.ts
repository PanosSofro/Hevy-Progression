import assert from "node:assert/strict";
import test from "node:test";
import {
  parseHevyProfileResponse,
  parseOAuthTokenResponse,
} from "./hevy-oauth";

test("OAuth token parsing accepts token responses without profile fields", () => {
  assert.deepEqual(
    parseOAuthTokenResponse({
      access_token: "access",
      refresh_token: "refresh",
      expires_in: 3600,
      token_type: "Bearer",
    }),
    {
      accessToken: "access",
      refreshToken: "refresh",
      userId: null,
      username: null,
      profilePic: null,
    },
  );
});

test("Hevy profile parsing accepts the user info response", () => {
  assert.deepEqual(
    parseHevyProfileResponse({
      data: {
        id: 123,
        name: "Hevy User",
        url: "https://hevy.com/user/hevy-user",
      },
    }),
    {
      userId: "123",
      username: "Hevy User",
      profilePic: null,
    },
  );
});
