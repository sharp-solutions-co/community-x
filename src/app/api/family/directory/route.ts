import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { isActivelyBanned } from "@/lib/permissions";
import { consumeRateLimit } from "@/lib/rate-limit";
import { getFamilyDirectoryPage } from "@/modules/family/queries";

export async function GET(request: Request) {
  const session = await auth.api.getSession({
    headers: await headers(),
  });

  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (isActivelyBanned(session.user)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const limit = await consumeRateLimit(
    `family:directory:${session.user.id}`,
    60,
    60 * 1000
  );
  if (!limit.allowed) {
    return NextResponse.json({ error: "Rate limit exceeded" }, { status: 429 });
  }

  const { searchParams } = new URL(request.url);
  const query = searchParams.get("q") ?? "";
  const cursor = searchParams.get("cursor");

  const page = await getFamilyDirectoryPage({
    viewerId: session.user.id,
    viewerName: session.user.name,
    query,
    cursor,
  });

  return NextResponse.json(page, {
    headers: { "Cache-Control": "private, no-store" },
  });
}
