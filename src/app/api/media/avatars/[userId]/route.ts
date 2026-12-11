import { eq } from "drizzle-orm";
import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { user } from "@/db/schema";
import { auth } from "@/lib/auth";
import { buildAvatarStorageKey, parseAvatarUrl } from "@/lib/avatar-utils";
import { isActivelyBanned, isModeratorOrAdmin } from "@/lib/permissions";
import { getMediaSignedReadUrl, readLocalMediaObject } from "@/lib/storage";

export async function GET(
  request: Request,
  context: { params: Promise<{ userId: string }> }
) {
  const { userId } = await context.params;
  if (!userId || !/^[a-zA-Z0-9_-]+$/.test(userId)) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const [row] = await db
    .select({
      id: user.id,
      image: user.image,
      banned: user.banned,
      banExpires: user.banExpires,
    })
    .from(user)
    .where(eq(user.id, userId))
    .limit(1);

  if (!row) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const parsed = parseAvatarUrl(row.image);
  if (!parsed || parsed.userId !== row.id) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const isBannedUser = isActivelyBanned(row);
  if (isBannedUser) {
    const session = await auth.api.getSession({
      headers: await headers(),
    });
    const canViewBanned =
      session &&
      !isActivelyBanned(session.user) &&
      isModeratorOrAdmin(session.user.role);
    if (!canViewBanned) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }
  }

  const storageKey = buildAvatarStorageKey(row.id, parsed.versionUuid);

  try {
    const signedUrl = await getMediaSignedReadUrl({
      storageKey,
      mimeType: "image/webp",
      originalName: "avatar.webp",
      kind: "image",
    });

    if (signedUrl) {
      return NextResponse.redirect(signedUrl, {
        status: 302,
        headers: {
          "Cache-Control": "private, no-store",
        },
      });
    }

    const buffer = await readLocalMediaObject(storageKey);

    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type": "image/webp",
        "Content-Disposition": "inline",
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": isBannedUser ? "private, no-store" : "private, max-age=300",
      },
    });
  } catch {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
}
