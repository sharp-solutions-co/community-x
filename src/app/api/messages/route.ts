import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { isActivelyBanned } from "@/lib/permissions";
import {
  getConversationThread,
  getUnreadDmCount,
  listBlockedUsers,
  listDmConversations,
} from "@/modules/dm/queries";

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

  const { searchParams } = new URL(request.url);
  if (searchParams.get("unreadOnly") === "1") {
    const unreadCount = await getUnreadDmCount(session.user.id);
    return NextResponse.json({ unreadCount }, { headers: noStoreHeaders });
  }

  const conversationId = searchParams.get("c");
  const recipientId = searchParams.get("to");
  const cursor = searchParams.get("cursor");

  if (
    (conversationId && conversationId.includes("\u0000")) ||
    (recipientId && recipientId.includes("\u0000"))
  ) {
    return NextResponse.json(
      { error: "Invalid query parameter." },
      { status: 400, headers: noStoreHeaders }
    );
  }

  if (conversationId || recipientId) {
    const thread = await getConversationThread({
      viewerId: session.user.id,
      conversationId,
      recipientId,
      cursor,
    });
    if (!thread) {
      return NextResponse.json(
        { error: "Not found" },
        { status: 404, headers: noStoreHeaders }
      );
    }
    return NextResponse.json(thread, { headers: noStoreHeaders });
  }

  const [inboxConversations, requestConversations, blockedUsers, unreadCount] =
    await Promise.all([
      listDmConversations(session.user.id, undefined, "inbox"),
      listDmConversations(session.user.id, undefined, "requests"),
      listBlockedUsers(session.user.id),
      getUnreadDmCount(session.user.id),
    ]);

  return NextResponse.json(
    {
      conversations: [...inboxConversations, ...requestConversations],
      blockedUsers,
      unreadCount,
    },
    { headers: noStoreHeaders }
  );
}
