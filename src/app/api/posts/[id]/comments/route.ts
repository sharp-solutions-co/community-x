import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { isActivelyBanned } from "@/lib/permissions";
import { getPostComments } from "@/modules/feed/queries";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const [{ id }, session] = await Promise.all([
    context.params,
    auth.api.getSession({ headers: await headers() }),
  ]);
  const { searchParams } = new URL(request.url);
  const cursor = searchParams.get("cursor");
  const rawLimit = Number(searchParams.get("limit") ?? "20");
  const limit = Number.isFinite(rawLimit) ? rawLimit : 20;

  const isViewerActive = Boolean(session && !isActivelyBanned(session.user));
  const viewerId = isViewerActive && session ? session.user.id : null;
  const viewerRole = isViewerActive && session ? session.user.role : null;

  const cacheHeaders = {
    "Cache-Control": session
      ? "private, no-store"
      : "public, max-age=0, must-revalidate",
    Vary: "Cookie",
  };

  const page = await getPostComments({
    postId: id,
    cursor,
    limit,
    viewerId,
    viewerRole,
  });
  if (!page) {
    return NextResponse.json(
      { error: "Not found" },
      { status: 404, headers: cacheHeaders }
    );
  }

  return NextResponse.json(page, { headers: cacheHeaders });
}
