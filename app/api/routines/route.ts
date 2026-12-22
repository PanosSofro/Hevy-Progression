import { callHevyApi, hevyErrorResponse, HevyApiError } from "@/lib/hevy";
import { getSessionUserIdOrNull } from "@/lib/session";

export const runtime = "nodejs";
const ROUTINES_PAGE_SIZE = 10;
const MAX_ROUTINES_PAGES = 50;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export async function GET(request: Request): Promise<Response> {
  const userId = await getSessionUserIdOrNull();
  if (!userId) {
    return Response.json(
      { error: "Unauthorized" },
      { status: 401, headers: { "Cache-Control": "no-store" } },
    );
  }

  const query = new URL(request.url).search;
  try {
    if (query) {
      const routines = await callHevyApi<unknown>(
        userId,
        `routines${query}`,
      );
      return Response.json(routines, {
        headers: { "Cache-Control": "no-store" },
      });
    }

    const firstPage = await callHevyApi<unknown>(
      userId,
      `routines?page=1&pageSize=${ROUTINES_PAGE_SIZE}`,
    );
    if (!isRecord(firstPage) || !Array.isArray(firstPage.routines)) {
      return Response.json(firstPage, {
        headers: { "Cache-Control": "no-store" },
      });
    }

    const pageCount =
      typeof firstPage.page_count === "number"
        ? firstPage.page_count
        : typeof firstPage.page_count === "string"
          ? Number(firstPage.page_count)
          : 1;
    if (!Number.isInteger(pageCount) || pageCount < 1) {
      throw new HevyApiError("Hevy returned invalid routine pagination", 502);
    }
    if (pageCount > MAX_ROUTINES_PAGES) {
      throw new HevyApiError(
        "Routine pagination exceeded the supported limit",
        502,
      );
    }

    const allRoutines = [...firstPage.routines];
    for (let page = 2; page <= pageCount; page += 1) {
      const response = await callHevyApi<unknown>(
        userId,
        `routines?page=${page}&pageSize=${ROUTINES_PAGE_SIZE}`,
      );
      if (!isRecord(response) || !Array.isArray(response.routines)) {
        throw new HevyApiError("Hevy returned an invalid routine page", 502);
      }
      allRoutines.push(...response.routines);
    }

    return Response.json(
      { ...firstPage, routines: allRoutines },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return hevyErrorResponse(error);
  }
}
