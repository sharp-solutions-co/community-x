"use client";

import { useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  Ban,
  Check,
  ChevronDown,
  Eye,
  EyeOff,
  RotateCcw,
  Search,
  X,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, useSyncExternalStore } from "react";
import { toast } from "sonner";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { UserAvatar } from "@/components/user-avatar";
import { formatRoleLabel } from "@/lib/post-theme";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { canBanTarget, isAdmin } from "@/lib/permissions";
import {
  banUserAction,
  changeUserRoleAction,
  moderateCommentAction,
  moderatePostAction,
  resolveReportAction,
  unbanUserAction,
} from "@/modules/moderation/actions";
import type {
  ModerationAuditItem,
  ModerationUserItem,
  OpenReportItem,
  PendingCommentItem,
  PendingPostItem,
} from "@/modules/moderation/queries";

const banDurationItems: Record<string, string> = {
  "1": "1 day",
  "7": "7 days",
  "30": "30 days",
  permanent: "Permanent",
};

const roleItems: Record<string, string> = {
  USER: "USER",
  MODERATOR: "MODERATOR",
  ADMIN: "ADMIN",
};

const emptySubscribe = () => () => {};

function formatDateTime(iso: string, timeZone?: string): string {
  return new Intl.DateTimeFormat("en-US", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone,
  }).format(new Date(iso));
}

export function ModerationWorkspace({
  currentUserId,
  currentUserRole,
  initialTab,
  initialSearch,
  initialHiddenQuery,
  initialHiddenPage,
  initialReportsPage,
  initialAuditPage,
  pendingPosts,
  pendingComments,
  hiddenPosts,
  hiddenComments,
  hiddenPostsTotal,
  hiddenCommentsTotal,
  openReports,
  openReportsTotal,
  users,
  userSearchError = false,
  auditLogs,
  auditLogsTotal,
}: {
  currentUserId: string;
  currentUserRole: string;
  initialTab: string;
  initialSearch: string;
  initialHiddenQuery: string;
  initialHiddenPage: number;
  initialReportsPage: number;
  initialAuditPage: number;
  pendingPosts: PendingPostItem[];
  pendingComments: PendingCommentItem[];
  hiddenPosts: PendingPostItem[];
  hiddenComments: PendingCommentItem[];
  hiddenPostsTotal: number;
  hiddenCommentsTotal: number;
  openReports: OpenReportItem[];
  openReportsTotal: number;
  users: ModerationUserItem[];
  userSearchError?: boolean;
  auditLogs: ModerationAuditItem[];
  auditLogsTotal: number;
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const mounted = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );
  const timeZone = mounted ? undefined : "UTC";
  const [busyIds, setBusyIds] = useState<Set<string>>(() => new Set());
  const busySetRef = useRef(new Set<string>());
  const [userSearch, setUserSearch] = useState(initialSearch);
  const [hiddenSearch, setHiddenSearch] = useState(initialHiddenQuery);
  const [banTarget, setBanTarget] = useState<{
    id: string;
    name: string;
    expectedBanned?: boolean;
    expectedBanExpires?: string | null;
  } | null>(null);
  const [banReason, setBanReason] = useState("");
  const [banDuration, setBanDuration] = useState<"1" | "7" | "30" | "permanent">(
    "7"
  );
  const [banError, setBanError] = useState<string | null>(null);
  const banOpRef = useRef(0);

  const pendingTotal = pendingPosts.length + pendingComments.length;
  const hiddenTotal = hiddenPostsTotal + hiddenCommentsTotal;
  const hiddenMaxPage = Math.max(
    1,
    Math.ceil(Math.max(hiddenPostsTotal, hiddenCommentsTotal) / 20)
  );
  const reportsMaxPage = Math.max(1, Math.ceil(openReportsTotal / 20));
  const auditMaxPage = Math.max(1, Math.ceil(auditLogsTotal / 30));
  const actorIsAdmin = isAdmin(currentUserRole);
  const banSubmitting = Boolean(banTarget && busyIds.has(banTarget.id));

  function setItemBusy(id: string, busy: boolean) {
    if (busy) {
      busySetRef.current.add(id);
    } else {
      busySetRef.current.delete(id);
    }
    setBusyIds((prev) => {
      const next = new Set(prev);
      if (busy) {
        next.add(id);
      } else {
        next.delete(id);
      }
      return next;
    });
  }

  function openBanDialog(target: {
    id: string;
    name: string;
    expectedBanned?: boolean;
    expectedBanExpires?: string | null;
  }) {
    banOpRef.current += 1;
    setBanTarget(target);
    setBanReason("");
    setBanDuration("7");
    setBanError(null);
  }

  function closeBanDialog() {
    banOpRef.current += 1;
    setBanTarget(null);
    setBanReason("");
    setBanDuration("7");
    setBanError(null);
  }

  function navigateTab(
    tab: string,
    search?: string,
    hq?: string,
    hp?: number,
    rp?: number,
    ap?: number
  ) {
    const params = new URLSearchParams();
    if (tab !== "pending") params.set("tab", tab);
    if (search && search.trim().length > 0) params.set("q", search.trim());
    if (hq && hq.trim().length > 0) params.set("hq", hq.trim());
    if (hp && hp > 1) params.set("hp", String(hp));
    if (rp && rp > 1) params.set("rp", String(rp));
    if (ap && ap > 1) params.set("ap", String(ap));
    const qs = params.toString();
    router.push(qs ? `/moderation?${qs}` : "/moderation");
  }

  async function handleModeratePost(
    id: string,
    decision: "approve" | "hide" | "restore",
    expectedStatus?: "pending" | "published" | "hidden"
  ) {
    if (busySetRef.current.has(id)) return;
    setItemBusy(id, true);
    try {
      const result = await moderatePostAction({ id, decision, expectedStatus });
      if (!result.ok) {
        toast.error(result.error);
        router.refresh();
        return;
      }
      toast.success(
        decision === "approve"
          ? "Post approved."
          : decision === "hide"
            ? "Post hidden."
            : "Post restored."
      );
      await queryClient.invalidateQueries({ queryKey: ["posts"] });
      router.refresh();
    } catch {
      toast.error("Could not update post.");
    } finally {
      setItemBusy(id, false);
    }
  }

  async function handleModerateComment(
    id: string,
    decision: "approve" | "hide" | "restore",
    expectedStatus?: "pending" | "published" | "hidden"
  ) {
    if (busySetRef.current.has(id)) return;
    setItemBusy(id, true);
    try {
      const result = await moderateCommentAction({
        id,
        decision,
        expectedStatus,
      });
      if (!result.ok) {
        toast.error(result.error);
        router.refresh();
        return;
      }
      toast.success(
        decision === "approve"
          ? "Comment approved."
          : decision === "hide"
            ? "Comment hidden."
            : "Comment restored."
      );
      if (result.postId) {
        await queryClient.invalidateQueries({
          queryKey: ["comments", result.postId],
        });
      }
      await queryClient.invalidateQueries({ queryKey: ["posts"] });
      router.refresh();
    } catch {
      toast.error("Could not update comment.");
    } finally {
      setItemBusy(id, false);
    }
  }

  async function handleResolveReport(
    reportId: string,
    decision: "resolved" | "dismissed"
  ) {
    if (busySetRef.current.has(reportId)) return;
    setItemBusy(reportId, true);
    try {
      const result = await resolveReportAction({ reportId, decision });
      if (!result.ok) {
        toast.error(result.error);
        router.refresh();
        return;
      }
      toast.success(
        decision === "resolved" ? "Report resolved." : "Report dismissed."
      );
      router.refresh();
    } catch {
      toast.error("Could not update report.");
    } finally {
      setItemBusy(reportId, false);
    }
  }

  async function handleBanSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!banTarget || busySetRef.current.has(banTarget.id)) return;
    const target = banTarget;
    const opToken = ++banOpRef.current;
    setBanError(null);
    setItemBusy(target.id, true);
    try {
      const result = await banUserAction({
        userId: target.id,
        reason: banReason,
        durationDays: banDuration,
        expectedBanned: target.expectedBanned,
        expectedBanExpires: target.expectedBanExpires,
      });
      if (!result.ok) {
        if (banOpRef.current === opToken) {
          setBanError(result.error);
        }
        router.refresh();
        return;
      }
      toast.success(`${target.name} has been suspended.`);
      if (banOpRef.current === opToken) {
        closeBanDialog();
      }
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["posts"] }),
        queryClient.invalidateQueries({ queryKey: ["comments"] }),
      ]);
      router.refresh();
    } catch {
      if (banOpRef.current === opToken) {
        setBanError("Could not suspend user.");
      }
    } finally {
      setItemBusy(target.id, false);
    }
  }

  async function handleUnban(u: ModerationUserItem) {
    if (busySetRef.current.has(u.id)) return;
    setItemBusy(u.id, true);
    try {
      const result = await unbanUserAction({
        userId: u.id,
        expectedBanReason: u.banReason,
        expectedBanExpires: u.banExpires,
        expectedSuspensionId: u.suspensionId,
      });
      if (!result.ok) {
        toast.error(result.error);
        router.refresh();
        return;
      }
      toast.success(`${u.name} has been unbanned.`);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["posts"] }),
        queryClient.invalidateQueries({ queryKey: ["comments"] }),
      ]);
      router.refresh();
    } catch {
      toast.error("Could not unban user.");
    } finally {
      setItemBusy(u.id, false);
    }
  }

  async function handleRoleChange(
    userId: string,
    role: "USER" | "MODERATOR" | "ADMIN"
  ) {
    if (busySetRef.current.has(userId)) return;
    setItemBusy(userId, true);
    try {
      const result = await changeUserRoleAction({ userId, role });
      if (!result.ok) {
        toast.error(result.error);
        router.refresh();
        return;
      }
      toast.success("Role updated.");
      router.refresh();
    } catch {
      toast.error("Could not update role.");
    } finally {
      setItemBusy(userId, false);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <button
          type="button"
          onClick={() => navigateTab("pending")}
          className="flex flex-col gap-1 rounded-2xl border border-border/70 bg-card p-4 text-left shadow-(--shadow-card) transition-colors hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <span className="text-xs font-medium text-muted-foreground">
            Pending Queue
          </span>
          <span className="font-heading text-2xl font-bold tabular-nums text-foreground">
            {pendingTotal}
          </span>
        </button>
        <button
          type="button"
          onClick={() => navigateTab("reports")}
          className="flex flex-col gap-1 rounded-2xl border border-border/70 bg-card p-4 text-left shadow-(--shadow-card) transition-colors hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <span className="text-xs font-medium text-muted-foreground">
            Open Reports
          </span>
          <span className="font-heading text-2xl font-bold tabular-nums text-destructive">
            {openReportsTotal}
          </span>
        </button>
        <button
          type="button"
          onClick={() => navigateTab("pending")}
          className="flex flex-col gap-1 rounded-2xl border border-border/70 bg-card p-4 text-left shadow-(--shadow-card) transition-colors hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <span className="text-xs font-medium text-muted-foreground">
            Hidden Items
          </span>
          <span className="font-heading text-2xl font-bold tabular-nums text-foreground">
            {hiddenTotal}
          </span>
        </button>
        <button
          type="button"
          onClick={() => navigateTab("audit")}
          className="flex flex-col gap-1 rounded-2xl border border-border/70 bg-card p-4 text-left shadow-(--shadow-card) transition-colors hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <span className="text-xs font-medium text-muted-foreground">
            Audit Entries
          </span>
          <span className="font-heading text-2xl font-bold tabular-nums text-foreground">
            {auditLogsTotal}
          </span>
        </button>
      </div>

      <div className="flex items-center justify-between gap-2">
        <span className="text-xs text-muted-foreground">
          Signed in as{" "}
          <strong className="text-foreground">
            {formatRoleLabel(currentUserRole)}
          </strong>
        </span>
      </div>

      <Tabs
        value={initialTab}
        onValueChange={(value) => {
          if (value) navigateTab(value, value === "users" ? userSearch : undefined);
        }}
      >
        <TabsList className="group-data-horizontal/tabs:h-auto w-full justify-start overflow-x-auto p-1">
          <TabsTrigger value="pending" className="min-h-11 shrink-0 gap-1.5">
            <span>Pending</span>
            {pendingTotal > 0 && <Badge>{pendingTotal}</Badge>}
          </TabsTrigger>
          <TabsTrigger value="reports" className="min-h-11 shrink-0 gap-1.5">
            <span>Reports</span>
            {openReportsTotal > 0 && (
              <Badge variant="destructive">{openReportsTotal}</Badge>
            )}
          </TabsTrigger>
          <TabsTrigger value="users" className="min-h-11 shrink-0">
            Users &amp; Bans
          </TabsTrigger>
          <TabsTrigger value="audit" className="min-h-11 shrink-0">
            Audit Log
          </TabsTrigger>
        </TabsList>

        <TabsContent value="pending" className="flex flex-col gap-4 pt-3">
          {pendingTotal === 0 ? (
            <Card>
              <CardContent className="py-8 text-center text-sm text-muted-foreground">
                No pending posts or comments waiting for approval.
              </CardContent>
            </Card>
          ) : (
            <div className="flex flex-col gap-3" aria-live="polite">
              {pendingPosts.map((post) => (
                <Card key={post.id}>
                  <CardHeader className="gap-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <UserAvatar
                          userId={post.authorId}
                          name={post.authorName}
                          image={post.authorImage}
                          size="xs"
                        />
                        <span className="text-sm font-medium">
                          {post.authorName}
                        </span>
                        <Badge variant="secondary">{post.type}</Badge>
                        <Badge variant="outline">pending</Badge>
                      </div>
                      <span className="text-xs text-muted-foreground">
                        {formatDateTime(post.createdAt, timeZone)}
                      </span>
                    </div>
                    {post.title && (
                      <CardTitle className="text-base">{post.title}</CardTitle>
                    )}
                  </CardHeader>
                  <CardContent className="flex flex-col gap-4">
                    <p className="whitespace-pre-line text-sm text-foreground">
                      {post.body}
                    </p>
                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        type="button"
                        disabled={busyIds.has(post.id)}
                        onClick={() => void handleModeratePost(post.id, "approve")}
                        className="min-h-11 gap-1.5"
                      >
                        <Check className="size-4" />
                        Approve
                      </Button>
                      <Button
                        type="button"
                        variant="destructive"
                        disabled={busyIds.has(post.id)}
                        onClick={() =>
                          void handleModeratePost(post.id, "hide", "pending")
                        }
                        className="min-h-11 gap-1.5"
                      >
                        <EyeOff className="size-4" />
                        Reject / Hide
                      </Button>
                      <Link
                        href={`/posts/${post.id}`}
                        className={buttonVariants({
                          variant: "outline",
                          className: "min-h-11 gap-1.5",
                        })}
                      >
                        <Eye className="size-4" />
                        Preview
                      </Link>
                    </div>
                  </CardContent>
                </Card>
              ))}

              {pendingComments.map((comment) => (
                <Card key={comment.id}>
                  <CardHeader className="gap-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <UserAvatar
                          userId={comment.authorId}
                          name={comment.authorName}
                          image={comment.authorImage}
                          size="xs"
                        />
                        <span className="text-sm font-medium">
                          {comment.authorName}
                        </span>
                        <Badge variant="secondary">comment</Badge>
                        <Badge variant="outline">pending</Badge>
                      </div>
                      <span className="text-xs text-muted-foreground">
                        {formatDateTime(comment.createdAt, timeZone)}
                      </span>
                    </div>
                  </CardHeader>
                  <CardContent className="flex flex-col gap-4">
                    {comment.body && (
                      <p className="whitespace-pre-line text-sm text-foreground">
                        {comment.body}
                      </p>
                    )}
                    {comment.imageUrl && (
                      <img
                        src={comment.imageUrl}
                        alt={`Pending attachment by ${comment.authorName}`}
                        className="max-h-56 w-fit rounded-xl border object-contain"
                      />
                    )}
                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        type="button"
                        disabled={busyIds.has(comment.id)}
                        onClick={() =>
                          void handleModerateComment(comment.id, "approve")
                        }
                        className="min-h-11 gap-1.5"
                      >
                        <Check className="size-4" />
                        Approve
                      </Button>
                      <Button
                        type="button"
                        variant="destructive"
                        disabled={busyIds.has(comment.id)}
                        onClick={() =>
                          void handleModerateComment(
                            comment.id,
                            "hide",
                            "pending"
                          )
                        }
                        className="min-h-11 gap-1.5"
                      >
                        <EyeOff className="size-4" />
                        Hide
                      </Button>
                      <Link
                        href={`/posts/${comment.postId}#comments`}
                        className={buttonVariants({
                          variant: "outline",
                          className: "min-h-11 gap-1.5",
                        })}
                      >
                        <Eye className="size-4" />
                        View post
                      </Link>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}

          {(hiddenTotal > 0 || initialHiddenQuery.length > 0) && (
            <details
              open={initialHiddenQuery.length > 0 || initialHiddenPage > 1}
              className="group rounded-xl border bg-card p-4"
            >
              <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between text-sm font-semibold">
                <span>Hidden Items ({hiddenTotal})</span>
                <ChevronDown
                  className="size-4 text-muted-foreground transition-transform group-open:rotate-180"
                  aria-hidden="true"
                />
              </summary>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  navigateTab("pending", initialSearch, hiddenSearch, 1);
                }}
                className="mt-3 flex flex-col gap-2 sm:flex-row"
              >
                <Input
                  aria-label="Search hidden items"
                  value={hiddenSearch}
                  onChange={(e) => setHiddenSearch(e.target.value)}
                  placeholder="Filter hidden posts or comments..."
                  className="min-h-11 text-base sm:text-sm"
                />
                <Button
                  type="submit"
                  variant="outline"
                  className="min-h-11 gap-1.5"
                >
                  <Search className="size-4" />
                  Filter
                </Button>
              </form>
              <div className="mt-3 flex flex-col gap-3">
                {hiddenPosts.map((post) => (
                  <div
                    key={post.id}
                    className="flex flex-col gap-2 rounded-lg border p-3 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant="outline">{post.type}</Badge>
                        <span className="text-sm font-medium">
                          {post.title || post.body.slice(0, 80)}
                        </span>
                      </div>
                      <p className="text-xs text-muted-foreground">
                        By {post.authorName} · {formatDateTime(post.createdAt, timeZone)}
                      </p>
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      disabled={busyIds.has(post.id)}
                      onClick={() => void handleModeratePost(post.id, "restore")}
                      className="min-h-11 shrink-0 gap-1.5"
                    >
                      <RotateCcw className="size-4" />
                      Restore
                    </Button>
                  </div>
                ))}

                {hiddenComments.map((comment) => (
                  <div
                    key={comment.id}
                    className="flex flex-col gap-2 rounded-lg border p-3 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant="outline">comment</Badge>
                        <span className="truncate text-sm font-medium">
                          {comment.body?.trim()
                            ? comment.body.trim().slice(0, 80)
                            : "(Media comment)"}
                        </span>
                      </div>
                      {comment.imageUrl && (
                        <img
                          src={comment.imageUrl}
                          alt={`Attachment on comment by ${comment.authorName}`}
                          className="mt-2 max-h-32 rounded-md border object-contain"
                        />
                      )}
                      <p className="text-xs text-muted-foreground">
                        By {comment.authorName} · {formatDateTime(comment.createdAt, timeZone)}
                      </p>
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      disabled={busyIds.has(comment.id)}
                      onClick={() =>
                        void handleModerateComment(comment.id, "restore")
                      }
                      className="min-h-11 shrink-0 gap-1.5"
                    >
                      <RotateCcw className="size-4" />
                      Restore
                    </Button>
                  </div>
                ))}
              </div>
              {(hiddenMaxPage > 1 || initialHiddenPage > 1) && (
                <div className="mt-3 flex items-center justify-between gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    disabled={initialHiddenPage <= 1}
                    onClick={() =>
                      navigateTab(
                        "pending",
                        initialSearch,
                        initialHiddenQuery,
                        Math.min(hiddenMaxPage, initialHiddenPage - 1)
                      )
                    }
                    className="min-h-11"
                  >
                    Previous
                  </Button>
                  <span className="text-xs text-muted-foreground">
                    Page {initialHiddenPage} of {hiddenMaxPage}
                  </span>
                  <Button
                    type="button"
                    variant="outline"
                    disabled={initialHiddenPage >= hiddenMaxPage}
                    onClick={() =>
                      navigateTab(
                        "pending",
                        initialSearch,
                        initialHiddenQuery,
                        initialHiddenPage + 1
                      )
                    }
                    className="min-h-11"
                  >
                    Next
                  </Button>
                </div>
              )}
            </details>
          )}
        </TabsContent>

        <TabsContent value="reports" className="flex flex-col gap-4 pt-3">
          {openReports.length === 0 ? (
            <Card>
              <CardContent className="flex flex-col items-center gap-3 py-8 text-center text-sm text-muted-foreground">
                <p>
                  {openReportsTotal > 0 && initialReportsPage > 1
                    ? "No open reports on this page."
                    : "No open reports to review."}
                </p>
                {openReportsTotal > 0 && initialReportsPage > 1 && (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() =>
                      navigateTab(
                        "reports",
                        initialSearch,
                        initialHiddenQuery,
                        initialHiddenPage,
                        reportsMaxPage
                      )
                    }
                    className="min-h-11"
                  >
                    Go to page {reportsMaxPage}
                  </Button>
                )}
              </CardContent>
            </Card>
          ) : (
            <div className="flex flex-col gap-3" aria-live="polite">
              {openReports.map((report) => {
                const canBanAuthor =
                  report.targetSummary.authorId &&
                  !report.targetSummary.authorBanned &&
                  canBanTarget({
                    actorRole: currentUserRole,
                    actorId: currentUserId,
                    targetRole: report.targetSummary.authorRole,
                    targetId: report.targetSummary.authorId,
                  });

                return (
                  <Card key={report.id}>
                    <CardHeader className="gap-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge variant="secondary">{report.targetType}</Badge>
                          <Badge variant="destructive">{report.reason}</Badge>
                          {report.openCountForTarget > 1 && (
                            <Badge variant="outline">
                              {report.openCountForTarget} open reports
                            </Badge>
                          )}
                        </div>
                        <span className="text-xs text-muted-foreground">
                          Reported by {report.reporterName} ·{" "}
                          {formatDateTime(report.createdAt, timeZone)}
                        </span>
                      </div>
                    </CardHeader>

                    <CardContent className="flex flex-col gap-4">
                      {report.details && (
                        <p className="rounded-md bg-muted px-3 py-2 text-sm">
                          Report note: {report.details}
                        </p>
                      )}

                      <div className="rounded-lg border p-3 text-sm">
                        <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                          {report.targetSummary.authorName && (
                            <UserAvatar
                              userId={report.targetSummary.authorId}
                              name={report.targetSummary.authorName}
                              image={report.targetSummary.authorImage}
                              size="xs"
                            />
                          )}
                          <span>
                            Target author:{" "}
                            <strong className="text-foreground">
                              {report.targetSummary.authorName ?? "Unknown"}
                            </strong>
                          </span>
                          {report.targetSummary.status && (
                            <Badge variant="outline">
                              {report.targetSummary.status}
                            </Badge>
                          )}
                          {report.targetSummary.isDeleted && (
                            <Badge variant="secondary">Deleted</Badge>
                          )}
                          {report.targetSummary.authorBanned && (
                            <Badge variant="destructive">Banned</Badge>
                          )}
                        </div>
                        {report.targetSummary.title && (
                          <p className="mt-1 font-medium">
                            {report.targetSummary.title}
                          </p>
                        )}
                        {report.targetSummary.body && (
                          <p className="mt-1 whitespace-pre-line text-muted-foreground">
                            {report.targetSummary.body}
                          </p>
                        )}
                        {report.targetSummary.imageUrl && (
                          <img
                            src={report.targetSummary.imageUrl}
                            alt={`Attachment on reported ${report.targetType}`}
                            className="mt-2 max-h-40 rounded-md border object-contain"
                          />
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {report.targetType === "post" &&
                          !report.targetSummary.isDeleted &&
                          report.targetSummary.status !== "hidden" && (
                            <Button
                              type="button"
                              variant="destructive"
                              disabled={busyIds.has(report.targetId)}
                              onClick={() =>
                                void handleModeratePost(
                                  report.targetId,
                                  "hide",
                                  report.targetSummary.status === "pending" ||
                                    report.targetSummary.status === "published"
                                    ? report.targetSummary.status
                                    : undefined
                                )
                              }
                              className="min-h-11 gap-1.5"
                            >
                              <EyeOff className="size-4" />
                              Hide post &amp; resolve
                            </Button>
                          )}

                        {report.targetType === "comment" &&
                          !report.targetSummary.isDeleted &&
                          report.targetSummary.status !== "hidden" && (
                            <Button
                              type="button"
                              variant="destructive"
                              disabled={busyIds.has(report.targetId)}
                              onClick={() =>
                                void handleModerateComment(
                                  report.targetId,
                                  "hide",
                                  report.targetSummary.status === "pending" ||
                                    report.targetSummary.status === "published"
                                    ? report.targetSummary.status
                                    : undefined
                                )
                              }
                              className="min-h-11 gap-1.5"
                            >
                              <EyeOff className="size-4" />
                              Hide comment &amp; resolve
                            </Button>
                          )}

                        {canBanAuthor &&
                          report.targetSummary.authorId &&
                          !report.targetSummary.authorBanned && (
                          <Button
                            type="button"
                            variant="outline"
                            onClick={() =>
                              openBanDialog({
                                id: report.targetSummary.authorId as string,
                                name:
                                  report.targetSummary.authorName ?? "User",
                              })
                            }
                            className="min-h-11 gap-1.5 text-destructive"
                          >
                            <Ban className="size-4" />
                            Ban user
                          </Button>
                        )}

                        <Button
                          type="button"
                          variant="outline"
                          disabled={busyIds.has(report.id)}
                          onClick={() =>
                            void handleResolveReport(report.id, "resolved")
                          }
                          className="min-h-11 gap-1.5"
                        >
                          <Check className="size-4" />
                          Mark resolved
                        </Button>

                        <Button
                          type="button"
                          variant="ghost"
                          disabled={busyIds.has(report.id)}
                          onClick={() =>
                            void handleResolveReport(report.id, "dismissed")
                          }
                          className="min-h-11 gap-1.5"
                        >
                          <X className="size-4" />
                          Dismiss
                        </Button>

                        {report.targetSummary.postId && (
                          <Link
                            href={`/posts/${report.targetSummary.postId}`}
                            className={buttonVariants({
                              variant: "ghost",
                              className: "min-h-11 gap-1.5",
                            })}
                          >
                            <Eye className="size-4" />
                            View
                          </Link>
                        )}
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
          {(reportsMaxPage > 1 || initialReportsPage > 1) && (
            <div className="flex items-center justify-between gap-2">
              <Button
                type="button"
                variant="outline"
                disabled={initialReportsPage <= 1}
                onClick={() =>
                  navigateTab(
                    "reports",
                    initialSearch,
                    initialHiddenQuery,
                    initialHiddenPage,
                    Math.min(reportsMaxPage, initialReportsPage - 1)
                  )
                }
                className="min-h-11"
              >
                Previous
              </Button>
              <span className="text-xs text-muted-foreground">
                Page {initialReportsPage} of {reportsMaxPage}
              </span>
              <Button
                type="button"
                variant="outline"
                disabled={initialReportsPage >= reportsMaxPage}
                onClick={() =>
                  navigateTab(
                    "reports",
                    initialSearch,
                    initialHiddenQuery,
                    initialHiddenPage,
                    initialReportsPage + 1
                  )
                }
                className="min-h-11"
              >
                Next
              </Button>
            </div>
          )}
        </TabsContent>

        <TabsContent value="users" className="flex flex-col gap-4 pt-3">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              navigateTab("users", userSearch);
            }}
            className="flex flex-col gap-2 sm:flex-row"
          >
            <Input
              aria-label="Search users by name or phone"
              value={userSearch}
              onChange={(e) => setUserSearch(e.target.value)}
              placeholder="Search by name or phone number..."
              className="min-h-11 text-base sm:text-sm"
            />
            <Button type="submit" variant="outline" className="min-h-11 gap-1.5">
              <Search className="size-4" />
              Search
            </Button>
          </form>

          {userSearchError ? (
            <Alert variant="destructive">
              <AlertCircle />
              <AlertTitle>Unable to load user search results</AlertTitle>
              <AlertDescription>
                Try clearing or adjusting your search query.
              </AlertDescription>
            </Alert>
          ) : users.length === 0 ? (
            <Card>
              <CardContent className="py-8 text-center text-sm text-muted-foreground">
                No matching users found.
              </CardContent>
            </Card>
          ) : (
            <div className="flex flex-col gap-3">
              {users.map((u) => {
                const allowBan = canBanTarget({
                  actorRole: currentUserRole,
                  actorId: currentUserId,
                  targetRole: u.role,
                  targetId: u.id,
                });

                return (
                  <Card key={u.id}>
                    <CardContent className="flex flex-col gap-3 pt-4 sm:flex-row sm:items-center sm:justify-between">
                      <div className="flex min-w-0 items-center gap-3">
                        <UserAvatar
                          userId={u.id}
                          name={u.name}
                          image={u.image}
                          size="md"
                        />
                        <div className="flex min-w-0 flex-col gap-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-medium">{u.name}</span>
                            <span className="font-mono text-xs text-muted-foreground">
                              ID: {u.id}
                            </span>
                            <Badge variant="secondary">{u.role}</Badge>
                            {u.activelyBanned ? (
                              <Badge variant="destructive">Banned</Badge>
                            ) : u.banned ? (
                              <Badge variant="outline">Ban expired</Badge>
                            ) : null}
                          </div>
                          {u.activelyBanned && u.banReason && (
                            <p className="text-xs text-destructive">
                              Reason: {u.banReason}
                              {u.banExpires
                                ? ` · Until ${formatDateTime(u.banExpires, timeZone)}`
                                : " · Permanent"}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {actorIsAdmin && u.id !== currentUserId && (
                          <Select
                            value={u.role}
                            items={roleItems}
                            disabled={busyIds.has(u.id)}
                            onValueChange={(value) => {
                              if (value) {
                                void handleRoleChange(
                                  u.id,
                                  value as "USER" | "MODERATOR" | "ADMIN"
                                );
                              }
                            }}
                          >
                            <SelectTrigger
                              aria-label={`Role for ${u.name}`}
                              className="min-h-11 w-36 text-base sm:text-sm"
                            >
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectGroup>
                                {Object.entries(roleItems).map(
                                  ([value, label]) => (
                                    <SelectItem key={value} value={value}>
                                      {label}
                                    </SelectItem>
                                  )
                                )}
                              </SelectGroup>
                            </SelectContent>
                          </Select>
                        )}

                        {allowBan &&
                          (u.activelyBanned ? (
                            <Button
                              type="button"
                              variant="outline"
                              disabled={busyIds.has(u.id)}
                              onClick={() => void handleUnban(u)}
                              className="min-h-11 gap-1.5"
                            >
                              <RotateCcw className="size-4" />
                              Unban
                            </Button>
                          ) : (
                            <Button
                              type="button"
                              variant="destructive"
                              disabled={busyIds.has(u.id)}
                              onClick={() =>
                                openBanDialog({
                                  id: u.id,
                                  name: u.name,
                                  expectedBanned: u.banned,
                                  expectedBanExpires: u.banExpires,
                                })
                              }
                              className="min-h-11 gap-1.5"
                            >
                              <Ban className="size-4" />
                              Ban
                            </Button>
                          ))}
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </TabsContent>

        <TabsContent value="audit" className="flex flex-col gap-3 pt-3">
          {auditLogs.length === 0 ? (
            <Card>
              <CardContent className="flex flex-col items-center gap-3 py-8 text-center text-sm text-muted-foreground">
                <p>
                  {auditLogsTotal > 0 && initialAuditPage > 1
                    ? "No audit entries on this page."
                    : "No moderation actions recorded yet."}
                </p>
                {auditLogsTotal > 0 && initialAuditPage > 1 && (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() =>
                      navigateTab(
                        "audit",
                        initialSearch,
                        initialHiddenQuery,
                        initialHiddenPage,
                        initialReportsPage,
                        auditMaxPage
                      )
                    }
                    className="min-h-11"
                  >
                    Go to page {auditMaxPage}
                  </Button>
                )}
              </CardContent>
            </Card>
          ) : (
            auditLogs.map((log) => (
              <Card key={log.id}>
                <CardContent className="flex flex-col gap-1 pt-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <UserAvatar
                        name={log.actorName ?? "Deleted moderator"}
                        image={log.actorImage}
                        size="xs"
                      />
                      <span className="text-sm font-medium">
                        {log.actorName ?? "Deleted moderator"}
                      </span>
                      <Badge variant="secondary">{log.action}</Badge>
                      <Badge variant="outline">{log.targetType}</Badge>
                    </div>
                    <span className="text-xs text-muted-foreground">
                      {formatDateTime(log.createdAt, timeZone)}
                    </span>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Target ID: {log.targetId}
                  </p>
                  {log.action === "role_changed" &&
                    typeof log.metadata.previousRole === "string" &&
                    typeof log.metadata.nextRole === "string" && (
                      <p className="text-sm text-foreground">
                        Role changed: {log.metadata.previousRole} to{" "}
                        {log.metadata.nextRole}
                      </p>
                    )}
                  {log.reason && (
                    <p className="text-sm text-foreground">{log.reason}</p>
                  )}
                </CardContent>
              </Card>
            ))
          )}
          {(auditMaxPage > 1 || initialAuditPage > 1) && (
            <div className="flex items-center justify-between gap-2">
              <Button
                type="button"
                variant="outline"
                disabled={initialAuditPage <= 1}
                onClick={() =>
                  navigateTab(
                    "audit",
                    initialSearch,
                    initialHiddenQuery,
                    initialHiddenPage,
                    initialReportsPage,
                    Math.min(auditMaxPage, initialAuditPage - 1)
                  )
                }
                className="min-h-11"
              >
                Previous
              </Button>
              <span className="text-xs text-muted-foreground">
                Page {initialAuditPage} of {auditMaxPage}
              </span>
              <Button
                type="button"
                variant="outline"
                disabled={initialAuditPage >= auditMaxPage}
                onClick={() =>
                  navigateTab(
                    "audit",
                    initialSearch,
                    initialHiddenQuery,
                    initialHiddenPage,
                    initialReportsPage,
                    initialAuditPage + 1
                  )
                }
                className="min-h-11"
              >
                Next
              </Button>
            </div>
          )}
        </TabsContent>
      </Tabs>

      <Dialog
        open={Boolean(banTarget)}
        onOpenChange={(open) => {
          if (!open && !banSubmitting) {
            closeBanDialog();
          }
        }}
      >
        <DialogContent
          showCloseButton={!banSubmitting}
          className="max-h-[90dvh] overflow-y-auto sm:max-w-md"
        >
          <DialogHeader>
            <DialogTitle>Suspend {banTarget?.name}</DialogTitle>
            <DialogDescription>
              {banTarget ? `Account ID: ${banTarget.id}. ` : ""}
              This revokes active sessions and prevents posting, commenting, and
              moderation actions until the suspension expires or is lifted.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleBanSubmit} className="flex flex-col gap-4">
            <Field>
              <FieldLabel htmlFor="ban-duration">Duration</FieldLabel>
              <Select
                value={banDuration}
                items={banDurationItems}
                disabled={banSubmitting}
                onValueChange={(value) => {
                  if (value) {
                    setBanDuration(value as "1" | "7" | "30" | "permanent");
                  }
                }}
              >
                <SelectTrigger
                  id="ban-duration"
                  className="min-h-11 w-full text-base sm:text-sm"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    {Object.entries(banDurationItems).map(([value, label]) => (
                      <SelectItem key={value} value={value}>
                        {label}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
            </Field>

            <Field>
              <FieldLabel htmlFor="ban-reason">Reason</FieldLabel>
              <Textarea
                id="ban-reason"
                value={banReason}
                onChange={(e) => setBanReason(e.target.value)}
                disabled={banSubmitting}
                required
                minLength={3}
                maxLength={500}
                rows={3}
                placeholder="Explain why this account is being suspended..."
                className="text-base sm:text-sm"
              />
            </Field>

            {banError && <FieldError>{banError}</FieldError>}

            <DialogFooter className="gap-2 sm:gap-2">
              <Button
                type="button"
                variant="outline"
                disabled={banSubmitting}
                onClick={closeBanDialog}
                className="min-h-11"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                variant="destructive"
                disabled={banSubmitting}
                className="min-h-11"
              >
                {banSubmitting ? "Suspending..." : "Confirm ban"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
