import { eq } from "drizzle-orm";
import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { postAttachments, posts, user } from "@/db/schema";
import { auth } from "@/lib/auth";
import { canPublishOfficialPost, isActivelyBanned } from "@/lib/permissions";
import {
  buildContentDisposition,
  getMediaSignedReadUrl,
  parseMediaDisposition,
  readLocalMediaObject,
} from "@/lib/storage";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const isUuid =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      id
    );
  if (!isUuid) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const rows = await db
    .select({
      attachment: {
        kind: postAttachments.kind,
        storageKey: postAttachments.storageKey,
        originalName: postAttachments.originalName,
        mimeType: postAttachments.mimeType,
      },
      post: {
        status: posts.status,
        deletedAt: posts.deletedAt,
        authorId: posts.authorId,
      },
      author: {
        banned: user.banned,
        banExpires: user.banExpires,
      },
    })
    .from(postAttachments)
    .innerJoin(posts, eq(postAttachments.postId, posts.id))
    .innerJoin(user, eq(posts.authorId, user.id))
    .where(eq(postAttachments.id, id))
    .limit(1);

  if (rows.length === 0) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const row = rows[0];
  const isBanned = isActivelyBanned(row.author);
  const isPubliclyVisible =
    row.post.status === "published" && row.post.deletedAt === null && !isBanned;

  if (!isPubliclyVisible) {
    const session = await auth.api.getSession({ headers: await headers() });
    const isSessionBanned = session ? isActivelyBanned(session.user) : false;
    const canBypass =
      Boolean(session) &&
      !isSessionBanned &&
      (canPublishOfficialPost(session?.user.role) ||
        (session?.user.id === row.post.authorId &&
          row.post.deletedAt === null &&
          !isBanned));
    if (!canBypass) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }
  }

  const disposition = parseMediaDisposition(
    request.url,
    row.attachment.kind === "pdf" ? "attachment" : "inline"
  );

  const signedUrl = await getMediaSignedReadUrl({
    storageKey: row.attachment.storageKey,
    mimeType: row.attachment.mimeType,
    originalName: row.attachment.originalName,
    kind: row.attachment.kind,
    disposition,
  });

  if (signedUrl) {
    return NextResponse.redirect(signedUrl, {
      status: 302,
      headers: { "Cache-Control": "private, no-store" },
    });
  }

  try {
    const bytes = await readLocalMediaObject(row.attachment.storageKey);

    return new NextResponse(new Uint8Array(bytes), {
      status: 200,
      headers: {
        "Content-Type": row.attachment.mimeType,
        "Content-Disposition": buildContentDisposition(
          disposition,
          row.attachment.originalName
        ),
        "X-Content-Type-Options": "nosniff",
        "X-Frame-Options": "SAMEORIGIN",
        "Content-Security-Policy":
          row.attachment.kind === "pdf"
            ? "default-src 'none'; script-src 'none'; frame-ancestors 'self'"
            : "frame-ancestors 'self'",
        "Cross-Origin-Resource-Policy": "same-origin",
        "Cache-Control": "private, no-store",
      },
    });
  } catch {
    return NextResponse.json({ error: "File not found" }, { status: 404 });
  }
}
