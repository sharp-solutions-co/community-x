import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { getFeedPage } from "@/modules/feed/queries";
import { feedFilterSchema } from "@/modules/feed/schemas";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const rawFilter = searchParams.get("filter") ?? "all";
  const parsedFilter = feedFilterSchema.safeParse(rawFilter);
  const filter = parsedFilter.success ? parsedFilter.data : "all";
  const cursor = searchParams.get("cursor");
  const rawQuery = searchParams.get("q");
  const q = typeof rawQuery === "string" ? rawQuery.replace(/\0/g, "").trim().slice(0, 80) : "";
  const rawAuthorId = searchParams.get("authorId");
  const authorId =
    typeof rawAuthorId === "string" && rawAuthorId.trim().length > 0
      ? rawAuthorId.trim().slice(0, 128)
      : null;
  const rawLimit = Number(searchParams.get("limit") ?? "15");
  const limit = Number.isFinite(rawLimit) ? rawLimit : 15;

  const session = await auth.api.getSession({
    headers: await headers(),
  });

  const page = await getFeedPage({
    filter,
    q,
    cursor,
    limit,
    viewerId: session?.user.id ?? null,
    authorId,
  });

  return NextResponse.json(page, {
    headers: {
      "Cache-Control": session
        ? "private, no-store"
        : "public, max-age=0, must-revalidate",
      Vary: "Cookie",
    },
  });
}
