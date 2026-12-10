import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { MessagesWorkspace } from "@/components/dm/messages-workspace";
import { Skeleton } from "@/components/ui/skeleton";
import { auth } from "@/lib/auth";
import { isActivelyBanned } from "@/lib/permissions";
import {
  getConversationThread,
  getUnreadDmCount,
  listBlockedUsers,
  listDmConversations,
} from "@/modules/dm/queries";

async function MessagesContent({
  searchParamsPromise,
}: {
  searchParamsPromise: Promise<{ c?: string; to?: string }>;
}) {
  const [session, sp] = await Promise.all([
    auth.api.getSession({ headers: await headers() }),
    searchParamsPromise,
  ]);

  if (!session) {
    redirect("/login");
  }

  if (isActivelyBanned(session.user)) {
    redirect("/");
  }

  const activeConversationId = typeof sp.c === "string" ? sp.c : null;
  const activeRecipientId = typeof sp.to === "string" ? sp.to : null;

  const [
    inboxConversations,
    requestConversations,
    blockedUsers,
    unreadCount,
    initialThread,
  ] = await Promise.all([
    listDmConversations(session.user.id, undefined, "inbox"),
    listDmConversations(session.user.id, undefined, "requests"),
    listBlockedUsers(session.user.id),
    getUnreadDmCount(session.user.id),
    activeConversationId || activeRecipientId
      ? getConversationThread({
          viewerId: session.user.id,
          conversationId: activeConversationId,
          recipientId: activeRecipientId,
        })
      : Promise.resolve(null),
  ]);

  return (
    <MessagesWorkspace
      currentUserId={session.user.id}
      initialConversations={[...inboxConversations, ...requestConversations]}
      initialBlockedUsers={blockedUsers}
      initialUnreadCount={unreadCount}
      initialThread={initialThread}
      activeConversationId={activeConversationId}
      activeRecipientId={activeRecipientId}
    />
  );
}

export default function MessagesPage({
  searchParams,
}: {
  searchParams: Promise<{ c?: string; to?: string }>;
}) {
  return (
    <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col px-4 py-6">
      <Suspense
        fallback={
          <div className="grid grid-cols-1 gap-4 md:grid-cols-[320px_1fr]">
            <Skeleton className="h-[65dvh] w-full rounded-xl" />
            <Skeleton className="h-[65dvh] w-full rounded-xl" />
          </div>
        }
      >
        <MessagesContent searchParamsPromise={searchParams} />
      </Suspense>
    </div>
  );
}
