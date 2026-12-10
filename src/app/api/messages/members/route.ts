import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { isActivelyBanned } from "@/lib/permissions";
import { consumeRateLimit } from "@/lib/rate-limit";
import { searchDmMembers } from "@/modules/dm/queries";

const noStoreHeaders = {
  "Cache-Control": "private, no-store",
};

export async function GET(request: Request) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) {
    return NextResponse.json(
      { error: "Unauthorized" },
      { status: 401, headers: noStoreHeaders }
    );
  }
  if (isActivelyBanned(session.user)) {
    return NextResponse.json(
      { error: "Forbidden" },
      { status: 403, headers: noStoreHeaders }
    );
  }

  const limit = await consumeRateLimit(
    `dm:search:${session.user.id}`,
    30,
    60 * 1000
  );
  if (!limit.allowed) {
    return NextResponse.json(
      { error: "Too many search requests." },
      { status: 429, headers: noStoreHeaders }
    );
  }

  const { searchParams } = new URL(request.url);
  const query = searchParams.get("q") ?? "";
  if (query.includes("\u0000")) {
    return NextResponse.json(
      { error: "Invalid search query." },
      { status: 400, headers: noStoreHeaders }
    );
  }
  const members = await searchDmMembers(session.user.id, query);

  return NextResponse.json({ members }, { headers: noStoreHeaders });
}
