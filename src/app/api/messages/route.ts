import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { isActivelyBanned } from "@/lib/permissions";
import {
  getConversationThread,
  getUnreadDmCount,
  listDmConversations,
} from "@/modules/dm/queries";

export async function GET(request: Request) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (isActivelyBanned(session.user)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { searchParams } = new URL(request.url);
  const conversationId = searchParams.get("c");
  const recipientId = searchParams.get("to");
  const cursor = searchParams.get("cursor");

  if (conversationId || recipientId) {
    const thread = await getConversationThread({
      viewerId: session.user.id,
      conversationId,
      recipientId,
      cursor,
    });
    if (!thread) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }
    return NextResponse.json(thread);
  }

  const [inboxConversations, requestConversations, unreadCount] =
    await Promise.all([
      listDmConversations(session.user.id, undefined, "inbox"),
      listDmConversations(session.user.id, undefined, "requests"),
      getUnreadDmCount(session.user.id),
    ]);

  return NextResponse.json({
    conversations: [...inboxConversations, ...requestConversations],
    unreadCount,
  });
}
