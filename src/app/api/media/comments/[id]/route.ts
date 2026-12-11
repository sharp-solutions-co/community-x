import { eq } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { comments, posts, user } from "@/db/schema";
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

  const postAuthor = alias(user, "post_author");

  const rows = await db
    .select({
      comment: {
        authorId: comments.authorId,
        status: comments.status,
        deletedAt: comments.deletedAt,
        imageStorageKey: comments.imageStorageKey,
        imageMimeType: comments.imageMimeType,
      },
      post: {
        authorId: posts.authorId,
        status: posts.status,
        deletedAt: posts.deletedAt,
      },
      author: {
        banned: user.banned,
        banExpires: user.banExpires,
      },
      postAuthor: {
        banned: postAuthor.banned,
        banExpires: postAuthor.banExpires,
      },
    })
    .from(comments)
    .innerJoin(posts, eq(comments.postId, posts.id))
    .innerJoin(user, eq(comments.authorId, user.id))
    .innerJoin(postAuthor, eq(posts.authorId, postAuthor.id))
    .where(eq(comments.id, id))
    .limit(1);

  if (
    rows.length === 0 ||
    !rows[0].comment.imageStorageKey ||
    !rows[0].comment.imageMimeType
  ) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const row = rows[0];
  const storageKey = row.comment.imageStorageKey;
  const mimeType = row.comment.imageMimeType;
  if (!storageKey || !mimeType) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const isBanned = isActivelyBanned(row.author);
  const isPostAuthorBanned = isActivelyBanned(row.postAuthor);
  const isVisible =
    row.post.status === "published" &&
    row.post.deletedAt === null &&
    row.comment.status === "published" &&
    row.comment.deletedAt === null &&
    !isBanned &&
    !isPostAuthorBanned;

  if (!isVisible) {
    const session = await auth.api.getSession({ headers: await headers() });
    const isSessionBanned = session ? isActivelyBanned(session.user) : false;
    const isOwnerPreview =
      Boolean(session) &&
      session?.user.id === row.post.authorId &&
      row.post.deletedAt === null &&
      row.comment.status === "published" &&
      row.comment.deletedAt === null &&
      !isBanned &&
      !isPostAuthorBanned;
    const canBypass =
      Boolean(session) &&
      !isSessionBanned &&
      (canPublishOfficialPost(session?.user.role) || isOwnerPreview);
    if (!canBypass) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }
  }

  const disposition = parseMediaDisposition(request.url);
  const ext =
    mimeType === "image/png"
      ? "png"
      : mimeType === "image/jpeg"
        ? "jpg"
        : "webp";
  const fileName = `comment-image.${ext}`;

  const signedUrl = await getMediaSignedReadUrl({
    storageKey,
    mimeType,
    originalName: fileName,
    kind: "image",
    disposition,
  });

  if (signedUrl) {
    return NextResponse.redirect(signedUrl, {
      status: 302,
      headers: { "Cache-Control": "private, no-store" },
    });
  }

  try {
    const bytes = await readLocalMediaObject(storageKey);
    return new NextResponse(new Uint8Array(bytes), {
      status: 200,
      headers: {
        "Content-Type": mimeType,
        "Content-Disposition": buildContentDisposition(disposition, fileName),
        "X-Content-Type-Options": "nosniff",
        "X-Frame-Options": "SAMEORIGIN",
        "Content-Security-Policy": "frame-ancestors 'self'",
        "Cross-Origin-Resource-Policy": "same-origin",
        "Cache-Control": "private, max-age=300",
      },
    });
  } catch {
    return NextResponse.json({ error: "File not found" }, { status: 404 });
  }
}
