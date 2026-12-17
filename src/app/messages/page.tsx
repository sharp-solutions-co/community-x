import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { MessagesWorkspace } from "@/components/dm/messages-workspace";
import { Skeleton } from "@/components/ui/skeleton";
import { auth } from "@/lib/auth";
import { isActivelyBanned } from "@/lib/permissions";
import { getMessagesWorkspaceData } from "@/modules/dm/queries";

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

  const { conversations, blockedUsers, unreadCount, initialThread } =
    await getMessagesWorkspaceData(session.user.id, {
      conversationId: activeConversationId,
      recipientId: activeRecipientId,
    });

  return (
    <MessagesWorkspace
      key={session.user.id}
      currentUserId={session.user.id}
      initialConversations={conversations}
      initialBlockedUsers={blockedUsers}
      initialUnreadCount={unreadCount}
      initialThread={initialThread}
      activeConversationId={activeConversationId}
      activeRecipientId={activeRecipientId}
    />
  );
}

export const metadata: Metadata = {
  title: "Messages",
};

export default function MessagesPage({
  searchParams,
}: {
  searchParams: Promise<{ c?: string; to?: string }>;
}) {
  return (
    <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col px-0 py-0 md:px-6 md:py-6">
      <Suspense
        fallback={
          <div className="grid grid-cols-1 gap-0 md:grid-cols-[320px_1fr] md:gap-4">
            <Skeleton className="h-[calc(100dvh-4rem)] w-full rounded-none md:h-[calc(100dvh-6.5rem)] md:rounded-2xl" />
            <Skeleton className="hidden h-[calc(100dvh-6.5rem)] w-full rounded-2xl md:block" />
          </div>
        }
      >
        <MessagesContent searchParamsPromise={searchParams} />
      </Suspense>
    </div>
  );
}
