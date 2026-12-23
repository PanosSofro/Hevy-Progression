import { getStoredProfile } from "@/lib/database";
import { getSessionUserIdOrNull } from "@/lib/session";

export const runtime = "nodejs";

export async function GET(): Promise<Response> {
  const userId = await getSessionUserIdOrNull();
  if (!userId) {
    return Response.json(
      { error: "Unauthorized" },
      { status: 401, headers: { "Cache-Control": "no-store" } },
    );
  }

  const profile = await getStoredProfile(userId);
  if (!profile) {
    return Response.json(
      { error: "Unauthorized" },
      { status: 401, headers: { "Cache-Control": "no-store" } },
    );
  }

  return Response.json(
    {
      user_id: profile.hevy_user_id,
      username: profile.username,
      profile_pic: profile.profile_pic,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
