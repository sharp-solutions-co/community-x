"use client";

import { useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  Check,
  ChevronRight,
  GitBranch,
  Phone,
  RotateCcw,
  Search,
  Trash2,
  Users,
  X,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { UserAvatar } from "@/components/user-avatar";
import { cn } from "@/lib/utils";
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
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  cancelFamilyRequestAction,
  deletePlaceholderAction,
  removeFamilyEdgeAction,
  respondToFamilyRequestAction,
} from "@/modules/family/actions";
import type {
  FamilyDirectoryItemDTO,
  FamilyDirectoryPageDTO,
  FamilyRequestDTO,
  FamilyTreeEdgeDTO,
  FamilyTreeGraphDTO,
  FamilyTreeNodeDTO,
} from "@/modules/family/queries";
import { AddRelativeDialog } from "./add-relative-dialog";

function computeGenerationTiers(
  focalNodeId: string,
  nodes: FamilyTreeNodeDTO[],
  edges: FamilyTreeEdgeDTO[]
): Array<{ tier: number; label: string; nodes: FamilyTreeNodeDTO[] }> {
  const tierMap = new Map<string, number>();
  tierMap.set(focalNodeId, 0);

  let changed = true;
  let guard = 0;
  while (changed && guard < 12) {
    changed = false;
    guard += 1;
    for (const edge of edges) {
      const fromTier = tierMap.get(edge.fromNodeId);
      const toTier = tierMap.get(edge.toNodeId);
      if (edge.relationType === "parent_of") {
        if (fromTier !== undefined && toTier === undefined) {
          tierMap.set(edge.toNodeId, fromTier + 1);
          changed = true;
        } else if (toTier !== undefined && fromTier === undefined) {
          tierMap.set(edge.fromNodeId, toTier - 1);
          changed = true;
        }
      } else {
        if (fromTier !== undefined && toTier === undefined) {
          tierMap.set(edge.toNodeId, fromTier);
          changed = true;
        } else if (toTier !== undefined && fromTier === undefined) {
          tierMap.set(edge.fromNodeId, toTier);
          changed = true;
        }
      }
    }
  }

  const grouped = new Map<number, FamilyTreeNodeDTO[]>();
  for (const node of nodes) {
    const tier = tierMap.get(node.id) ?? 0;
    const list = grouped.get(tier) ?? [];
    list.push(node);
    grouped.set(tier, list);
  }

  const labelForTier = (tier: number) => {
    if (tier === -3) return "Great-Grandparents";
    if (tier === -2) return "Grandparents";
    if (tier === -1) return "Parents & Elders";
    if (tier === 0) return "Current Generation";
    if (tier === 1) return "Children";
    if (tier === 2) return "Grandchildren";
    if (tier === 3) return "Great-Grandchildren";
    return tier < 0 ? `Ancestors (${Math.abs(tier)})` : `Descendants (${tier})`;
  };

  return Array.from(grouped.entries())
    .sort(([a], [b]) => a - b)
    .map(([tier, tierNodes]) => ({
      tier,
      label: labelForTier(tier),
      nodes: tierNodes,
    }));
}

function formatRelationLabel(req: FamilyRequestDTO): string {
  if (req.relationType === "spouse_of") {
    return `${req.fromNodeName} ↔ Spouse ↔ ${req.toNodeName}`;
  }
  if (req.relationType === "sibling_of") {
    return `${req.fromNodeName} ↔ Sibling ↔ ${req.toNodeName}`;
  }
  return `${req.fromNodeName} → Parent of → ${req.toNodeName}`;
}

export function FamilyTreeWorkspace({
  graph,
  initialDirectory,
  requests,
  currentUserId,
  initialTab = "tree",
  maxTreeDepth = 4,
}: {
  graph: FamilyTreeGraphDTO;
  initialDirectory: FamilyDirectoryPageDTO;
  requests: {
    incoming: FamilyRequestDTO[];
    outgoing: FamilyRequestDTO[];
  };
  currentUserId: string;
  initialTab?: "tree" | "directory" | "requests";
  maxTreeDepth?: number;
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<"tree" | "directory" | "requests">(
    initialTab
  );
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [addAnchorNode, setAddAnchorNode] = useState<{
    id: string;
    name: string;
  } | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [prevInitialDirectory, setPrevInitialDirectory] =
    useState(initialDirectory);
  const [dirSearchInput, setDirSearchInput] = useState("");
  const [dirSubmittedQuery, setDirSubmittedQuery] = useState("");
  const [dirLoadedQuery, setDirLoadedQuery] = useState("");
  const [dirItems, setDirItems] = useState<FamilyDirectoryItemDTO[]>(
    initialDirectory.items
  );
  const [dirNextCursor, setDirNextCursor] = useState<string | null>(
    initialDirectory.nextCursor
  );
  const [dirTotalCount, setDirTotalCount] = useState(
    initialDirectory.totalCount
  );
  const [dirLoading, setDirLoading] = useState(false);
  const [dirError, setDirError] = useState<string | null>(null);
  const dirGenerationRef = useRef(0);
  const dirAbortRef = useRef<AbortController | null>(null);
  const prevEffectDirectoryRef = useRef(initialDirectory);
  const dirSubmittedQueryRef = useRef("");

  if (prevInitialDirectory !== initialDirectory) {
    setPrevInitialDirectory(initialDirectory);
    if (dirSubmittedQuery === "") {
      setDirItems(initialDirectory.items);
      setDirNextCursor(initialDirectory.nextCursor);
      setDirTotalCount(initialDirectory.totalCount);
      setDirLoadedQuery("");
      setDirError(null);
      setDirLoading(false);
    } else {
      setDirError(null);
      setDirLoading(true);
    }
  }

  const executeDirectoryFetch = useCallback(
    async (query: string, cursor: string | null, append: boolean) => {
      const normalizedQuery = query.trim();
      const generation = ++dirGenerationRef.current;
      dirAbortRef.current?.abort();
      const controller = new AbortController();
      dirAbortRef.current = controller;

      try {
        const params = new URLSearchParams();
        if (normalizedQuery.length > 0) params.set("q", normalizedQuery);
        if (cursor) params.set("cursor", cursor);
        const res = await fetch(`/api/family/directory?${params.toString()}`, {
          signal: controller.signal,
          cache: "no-store",
        });
        const json = (await res.json()) as Partial<FamilyDirectoryPageDTO> & {
          error?: string;
        };
        if (generation !== dirGenerationRef.current) return;
        if (!res.ok || !Array.isArray(json.items)) {
          setDirError(json.error ?? "Could not load directory.");
          return;
        }
        setDirLoadedQuery(normalizedQuery);
        setDirItems((prev) => (append ? [...prev, ...json.items!] : json.items!));
        setDirNextCursor(json.nextCursor ?? null);
        setDirTotalCount(json.totalCount ?? json.items.length);
      } catch (err: unknown) {
        if (
          (err instanceof DOMException && err.name === "AbortError") ||
          generation !== dirGenerationRef.current
        ) {
          return;
        }
        setDirError("Could not load directory right now.");
      } finally {
        if (generation === dirGenerationRef.current) {
          dirAbortRef.current = null;
          setDirLoading(false);
        }
      }
    },
    []
  );

  useEffect(() => {
    if (prevEffectDirectoryRef.current === initialDirectory) return;
    prevEffectDirectoryRef.current = initialDirectory;
    dirGenerationRef.current += 1;
    dirAbortRef.current?.abort();
    dirAbortRef.current = null;

    if (dirSubmittedQueryRef.current !== "") {
      void executeDirectoryFetch(dirSubmittedQueryRef.current, null, false);
    }
  }, [initialDirectory, executeDirectoryFetch]);

  useEffect(() => {
    return () => {
      dirAbortRef.current?.abort();
    };
  }, []);

  const generations = useMemo(
    () => computeGenerationTiers(graph.focalNodeId, graph.nodes, graph.edges),
    [graph.focalNodeId, graph.nodes, graph.edges]
  );

  const focalNode =
    graph.nodes.find((n) => n.id === graph.focalNodeId) ?? graph.nodes[0];

  const nodeMap = useMemo(
    () => new Map(graph.nodes.map((n) => [n.id, n])),
    [graph.nodes]
  );

  const dirNodeMap = useMemo(
    () => new Map(dirItems.map((n) => [n.id, n])),
    [dirItems]
  );

  const selectedNode: FamilyTreeNodeDTO | null = useMemo(() => {
    if (!selectedNodeId) return null;
    return nodeMap.get(selectedNodeId) ?? dirNodeMap.get(selectedNodeId) ?? null;
  }, [selectedNodeId, nodeMap, dirNodeMap]);

  const selectedConnections = useMemo(() => {
    if (!selectedNode) return [];
    const byId = new Map<
      string,
      { id: string; label: string; canRemove: boolean }
    >();

    for (const edge of graph.edges) {
      if (
        edge.fromNodeId !== selectedNode.id &&
        edge.toNodeId !== selectedNode.id
      ) {
        continue;
      }
      const otherId =
        edge.fromNodeId === selectedNode.id ? edge.toNodeId : edge.fromNodeId;
      const other = nodeMap.get(otherId) ?? dirNodeMap.get(otherId);
      const canRemove =
        selectedNode.userId === currentUserId ||
        selectedNode.managedByUserId === currentUserId ||
        other?.userId === currentUserId ||
        other?.managedByUserId === currentUserId;
      const label =
        edge.relationType === "parent_of"
          ? edge.fromNodeId === selectedNode.id
            ? `Parent of ${other?.displayName ?? "Relative"}`
            : `Child of ${other?.displayName ?? "Relative"}`
          : `${edge.relationType === "spouse_of" ? "Spouse" : "Sibling"}: ${other?.displayName ?? "Relative"}`;
      byId.set(edge.id, { id: edge.id, label, canRemove });
    }

    const dirEntry = dirNodeMap.get(selectedNode.id);
    if (dirEntry) {
      for (const edge of dirEntry.directEdges) {
        if (byId.has(edge.id)) continue;
        const label =
          edge.relationType === "parent_of"
            ? edge.fromNodeId === selectedNode.id
              ? `Parent of ${edge.otherNodeName}`
              : `Child of ${edge.otherNodeName}`
            : `${edge.relationType === "spouse_of" ? "Spouse" : "Sibling"}: ${edge.otherNodeName}`;
        byId.set(edge.id, {
          id: edge.id,
          label,
          canRemove: edge.canRemove,
        });
      }
    }

    return Array.from(byId.values());
  }, [selectedNode, graph.edges, nodeMap, dirNodeMap, currentUserId]);

  async function loadDirectory(
    query: string,
    cursor: string | null,
    append: boolean
  ) {
    const normalizedQuery = query.trim();
    if (!append) {
      dirSubmittedQueryRef.current = normalizedQuery;
      setDirSubmittedQuery(normalizedQuery);
    }
    setDirLoading(true);
    setDirError(null);
    await executeDirectoryFetch(normalizedQuery, cursor, append);
  }

  function clearCachedFeedQueries() {
    queryClient.removeQueries({ queryKey: ["posts", currentUserId] });
    void queryClient.invalidateQueries({ queryKey: ["posts", currentUserId] });
  }

  function navigateTree(focalId: string, depth: number) {
    const params = new URLSearchParams();
    if (focalId !== graph.viewerNodeId) {
      params.set("focus", focalId);
    }
    if (depth !== 3) {
      params.set("depth", String(depth));
    }
    const qs = params.toString();
    router.push(qs ? `/family?${qs}` : "/family");
  }

  async function handleRespond(
    requestId: string,
    decision: "accepted" | "declined"
  ) {
    setBusyId(requestId);
    try {
      const result = await respondToFamilyRequestAction({
        requestId,
        decision,
      });
      if (!result.ok) {
        toast.error(result.error);
        if (result.code === "NOT_PENDING") {
          router.refresh();
        }
        return;
      }
      if (decision === "accepted") {
        clearCachedFeedQueries();
      }
      toast.success(
        decision === "accepted"
          ? "Family connection accepted."
          : "Request declined."
      );
      router.refresh();
    } catch {
      toast.error("Could not update request.");
    } finally {
      setBusyId(null);
    }
  }

  async function handleCancel(requestId: string) {
    setBusyId(requestId);
    try {
      const result = await cancelFamilyRequestAction(requestId);
      if (!result.ok) {
        toast.error(result.error);
        if (result.code === "NOT_PENDING") {
          router.refresh();
        }
        return;
      }
      toast.success("Request cancelled.");
      router.refresh();
    } catch {
      toast.error("Could not cancel request.");
    } finally {
      setBusyId(null);
    }
  }

  async function handleRemoveEdge(edgeId: string) {
    setBusyId(edgeId);
    try {
      const result = await removeFamilyEdgeAction(edgeId);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      clearCachedFeedQueries();
      toast.success("Connection removed.");
      setSelectedNodeId(null);
      if (dirSubmittedQueryRef.current !== "") {
        void loadDirectory(dirSubmittedQueryRef.current, null, false);
      }
      router.refresh();
    } catch {
      toast.error("Could not remove connection.");
    } finally {
      setBusyId(null);
    }
  }

  async function handleDeletePlaceholder(nodeId: string) {
    setBusyId(`delete:${nodeId}`);
    try {
      const result = await deletePlaceholderAction(nodeId);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      clearCachedFeedQueries();
      toast.success("Unregistered relative deleted.");
      setSelectedNodeId(null);
      if (dirSubmittedQueryRef.current !== "") {
        void loadDirectory(dirSubmittedQueryRef.current, null, false);
      }
      router.refresh();
    } catch {
      toast.error("Could not delete relative.");
    } finally {
      setBusyId(null);
    }
  }

  const pendingTotal = requests.incoming.length;

  return (
    <div className="flex flex-col gap-5">
      <Tabs
        value={activeTab}
        onValueChange={(v) => {
          if (v === "tree" || v === "directory" || v === "requests") {
            setActiveTab(v);
          }
        }}
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <TabsList className="w-full justify-start overflow-x-auto overflow-y-hidden rounded-xl bg-muted p-1 sm:w-fit [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            <TabsTrigger
              value="tree"
              className="min-h-11 flex-1 shrink-0 gap-1.5 rounded-lg px-3 text-xs font-medium sm:flex-initial sm:px-4 sm:text-sm data-active:bg-card data-active:text-foreground data-active:shadow-xs dark:data-active:bg-secondary dark:data-active:text-secondary-foreground"
            >
              <GitBranch className="size-4" />
              Tree
            </TabsTrigger>
            <TabsTrigger
              value="directory"
              className="min-h-11 flex-1 shrink-0 gap-1.5 rounded-lg px-3 text-xs font-medium tabular-nums sm:flex-initial sm:px-4 sm:text-sm data-active:bg-card data-active:text-foreground data-active:shadow-xs dark:data-active:bg-secondary dark:data-active:text-secondary-foreground"
            >
              <Users className="size-4" />
              Relatives ({initialDirectory.totalCount})
            </TabsTrigger>
            <TabsTrigger
              value="requests"
              className="min-h-11 flex-1 shrink-0 gap-1.5 rounded-lg px-3 text-xs font-medium tabular-nums sm:flex-initial sm:px-4 sm:text-sm data-active:bg-card data-active:text-foreground data-active:shadow-xs dark:data-active:bg-secondary dark:data-active:text-secondary-foreground"
            >
              Requests
              {pendingTotal > 0 && (
                <span className="inline-flex min-w-5 items-center justify-center rounded-full bg-primary px-1.5 text-[11px] font-semibold leading-5 text-primary-foreground">
                  {pendingTotal}
                </span>
              )}
            </TabsTrigger>
          </TabsList>

          {focalNode &&
            (focalNode.userId === currentUserId ||
              focalNode.managedByUserId === currentUserId) && (
              <AddRelativeDialog
                anchorNodeId={focalNode.id}
                anchorNodeName={focalNode.displayName}
              />
            )}
        </div>

        <TabsContent value="tree" className="pt-4">
          <div className="flex flex-col gap-6">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-col gap-1.5 sm:flex-row sm:items-center sm:gap-2">
                <span className="text-xs font-medium text-muted-foreground sm:text-sm">
                  Depth
                </span>
                <div
                  role="group"
                  aria-label="Tree depth"
                  className="grid w-full grid-cols-4 rounded-xl bg-muted p-1 sm:inline-flex sm:w-auto"
                >
                  {[1, 2, 3, 4].map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => navigateTree(graph.focalNodeId, d)}
                      aria-pressed={graph.maxDepth === d}
                      className={cn(
                        "min-h-10 rounded-lg px-2 text-xs font-medium tabular-nums transition-colors sm:min-h-9 sm:px-3 pointer-coarse:min-h-11",
                        graph.maxDepth === d
                          ? "bg-card font-semibold text-foreground shadow-xs dark:bg-secondary dark:text-secondary-foreground"
                          : "text-muted-foreground hover:text-foreground"
                      )}
                    >
                      {d} {d === 1 ? "gen" : "gens"}
                    </button>
                  ))}
                </div>
              </div>

              {graph.focalNodeId !== graph.viewerNodeId && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => navigateTree(graph.viewerNodeId, graph.maxDepth)}
                  className="min-h-11 gap-1.5"
                >
                  <RotateCcw className="size-3.5" />
                  <span>Back to my tree</span>
                </Button>
              )}
            </div>

            {graph.isTruncated && (
              <Alert>
                <AlertCircle />
                <AlertTitle>Tree view limited to 150 relatives</AlertTitle>
                <AlertDescription>
                  Use the Relatives tab to search, view, or disconnect any
                  relative within {maxTreeDepth} generations.
                </AlertDescription>
              </Alert>
            )}
            {generations.map((gen, genIdx) => (
              <section
                key={gen.tier}
                aria-label={gen.label}
                className={cn(
                  "relative flex flex-col items-center gap-3",
                  genIdx > 0 &&
                    "before:absolute before:-top-5 before:left-1/2 before:h-4 before:w-px before:bg-border"
                )}
              >
                <h2 className="bg-background px-3 text-sm font-medium text-muted-foreground">
                  {gen.label}
                </h2>
                <div
                  className={cn(
                    "w-full",
                    gen.nodes.length === 1
                      ? "flex justify-center"
                      : "grid grid-cols-2 gap-2.5 sm:flex sm:flex-wrap sm:justify-center sm:gap-3"
                  )}
                >
                  {gen.nodes.map((node) => {
                    const isFocal = node.id === graph.focalNodeId;
                    const isViewer = node.id === graph.viewerNodeId;
                    const lifeYears = [
                      node.birthYear ? `b. ${node.birthYear}` : null,
                      node.deathYear ? `d. ${node.deathYear}` : null,
                      node.isDeceased && !node.deathYear ? "Deceased" : null,
                    ]
                      .filter(Boolean)
                      .join(" · ");
                    return (
                      <button
                        key={node.id}
                        type="button"
                        onClick={() => setSelectedNodeId(node.id)}
                        className={cn(
                          "flex min-w-0 flex-col items-center gap-2 rounded-2xl border bg-card p-3 text-center transition-colors hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:w-44 sm:shrink-0 sm:p-4",
                          gen.nodes.length === 1 ? "w-44" : "w-full",
                          isFocal
                            ? "border-primary bg-primary/5 ring-2 ring-primary ring-offset-2 ring-offset-background"
                            : node.kind === "placeholder"
                              ? "border-dashed bg-muted/30"
                              : "border-border/75"
                        )}
                      >
                        <UserAvatar
                          userId={node.userId ?? node.id}
                          name={node.displayName}
                          image={node.image}
                          isPlaceholder={node.kind === "placeholder"}
                          size={isFocal ? "xl" : "lg"}
                        />
                        <div className="flex w-full flex-col items-center gap-0.5">
                          <span className="line-clamp-2 text-sm font-semibold text-foreground">
                            {node.displayName}
                          </span>
                          {lifeYears && (
                            <span className="text-[11px] text-muted-foreground">
                              {lifeYears}
                            </span>
                          )}
                          {(isViewer || isFocal) && (
                            <span className="text-[11px] font-medium text-primary">
                              {isViewer ? "You" : "Focused"}
                            </span>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>
            ))}
          </div>
        </TabsContent>

        <TabsContent value="directory" className="pt-3">
          <div className="flex flex-col gap-4">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void loadDirectory(dirSearchInput, null, false);
              }}
              className="flex flex-col gap-2 sm:flex-row"
            >
              <div className="relative flex-1">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
                  aria-hidden="true"
                />
                <Input
                  value={dirSearchInput}
                  onChange={(e) => setDirSearchInput(e.target.value)}
                  placeholder="Search connected relatives by name..."
                  aria-label="Search family directory"
                  className="min-h-11 pl-9 pr-11 text-base sm:text-sm"
                />
                {dirSearchInput.length > 0 && (
                  <button
                    type="button"
                    aria-label="Clear directory search"
                    onClick={() => {
                      setDirSearchInput("");
                      if (dirSubmittedQuery !== "" || dirLoadedQuery !== "") {
                        void loadDirectory("", null, false);
                      }
                    }}
                    className="absolute right-0 top-1/2 inline-flex size-11 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground hover:text-foreground"
                  >
                    <X className="size-4" aria-hidden="true" />
                  </button>
                )}
              </div>
              <Button
                type="submit"
                variant="secondary"
                disabled={dirLoading}
                className="min-h-11 shrink-0 px-5 font-medium"
              >
                {dirLoading ? "Searching..." : "Search"}
              </Button>
            </form>

            {dirError && (
              <Alert variant="destructive">
                <AlertCircle />
                <AlertTitle>Error</AlertTitle>
                <AlertDescription>{dirError}</AlertDescription>
              </Alert>
            )}

            {dirItems.length === 0 ? (
              <p className="rounded-xl border border-dashed bg-card p-8 text-center text-sm text-muted-foreground">
                No matching relatives found in your directory.
              </p>
            ) : (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {dirItems.map((node) => {
                  const relationMeta = [
                    node.depth === 0
                      ? "Your profile"
                      : node.depth > 4
                        ? "Managed record"
                        : `${node.depth} degree${node.depth > 1 ? "s" : ""} away`,
                    node.birthYear
                      ? node.deathYear
                        ? `${node.birthYear}–${node.deathYear}`
                        : `b. ${node.birthYear}`
                      : null,
                  ]
                    .filter(Boolean)
                    .join(" · ");

                  return (
                    <div
                      key={node.id}
                      className="flex flex-col justify-between gap-3 rounded-xl border border-border bg-card p-4 transition-colors hover:border-border/80 hover:bg-muted/20"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex min-w-0 items-center gap-3">
                          <UserAvatar
                            userId={node.userId ?? node.id}
                            name={node.displayName}
                            image={node.image}
                            isPlaceholder={node.kind === "placeholder"}
                            size="md"
                          />
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <p className="truncate font-heading text-sm font-semibold text-foreground">
                                {node.displayName}
                              </p>
                              <Badge
                                variant={
                                  node.kind === "user" ? "secondary" : "outline"
                                }
                                className="h-5 px-2 text-[11px] font-medium"
                              >
                                {node.kind === "user"
                                  ? node.depth === 0
                                    ? "You"
                                    : "Member"
                                  : "Placeholder"}
                              </Badge>
                            </div>
                            <p className="mt-0.5 truncate text-xs text-muted-foreground tabular-nums">
                              {relationMeta}
                            </p>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-2 border-t border-border/50 pt-2.5">
                        {node.phoneNumber ? (
                          <a
                            href={`tel:${node.phoneNumber}`}
                            className="inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-muted/60 px-2.5 text-xs font-mono text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                          >
                            <Phone
                              className="size-3.5 text-primary"
                              aria-hidden="true"
                            />
                            <span>{node.phoneNumber}</span>
                          </a>
                        ) : (
                          <span className="text-xs text-muted-foreground">
                            {node.kind === "user"
                              ? "Registered member"
                              : "Family record"}
                          </span>
                        )}

                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => setSelectedNodeId(node.id)}
                          className="ml-auto min-h-10 gap-1 px-2.5 text-xs font-semibold text-primary hover:bg-primary/10 hover:text-primary"
                        >
                          <span>View details</span>
                          <ChevronRight className="size-3.5" aria-hidden="true" />
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {dirNextCursor && (
              <div className="flex flex-col items-center gap-2 pt-1">
                <p className="text-xs text-muted-foreground">
                  Showing {dirItems.length} of {dirTotalCount} relatives
                </p>
                <Button
                  type="button"
                  variant="outline"
                  disabled={dirLoading || dirSubmittedQuery !== dirLoadedQuery}
                  onClick={() =>
                    void loadDirectory(dirLoadedQuery, dirNextCursor, true)
                  }
                  className="min-h-11 w-full sm:w-auto"
                >
                  {dirLoading ? "Loading..." : "Load more relatives"}
                </Button>
              </div>
            )}
          </div>
        </TabsContent>

        <TabsContent value="requests" className="pt-3">
          <div className="flex flex-col gap-4">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">
                  Incoming Requests ({requests.incoming.length})
                </CardTitle>
              </CardHeader>
              <CardContent>
                {requests.incoming.length === 0 ? (
                  <p className="text-sm text-muted-foreground">
                    No pending incoming requests.
                  </p>
                ) : (
                  <ul className="divide-y">
                    {requests.incoming.map((req) => (
                      <li
                        key={req.id}
                        className="flex flex-col gap-3 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="flex items-start gap-3">
                          <UserAvatar
                            userId={req.counterpartUserId}
                            name={req.counterpartName}
                            image={req.counterpartImage}
                            size="md"
                          />
                          <div className="flex flex-col gap-1">
                            <p className="text-sm font-medium">
                              {req.counterpartName}
                            </p>
                            <p className="text-xs text-muted-foreground">
                              {formatRelationLabel(req)}
                            </p>
                            {req.message && (
                              <p className="text-xs text-foreground">
                                &ldquo;{req.message}&rdquo;
                              </p>
                            )}
                          </div>
                        </div>
                        <div className="flex gap-2">
                          <Button
                            type="button"
                            disabled={busyId === req.id}
                            onClick={() =>
                              void handleRespond(req.id, "accepted")
                            }
                            className="min-h-11 flex-1 sm:flex-initial"
                          >
                            <Check data-icon="inline-start" />
                            Accept
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            disabled={busyId === req.id}
                            onClick={() =>
                              void handleRespond(req.id, "declined")
                            }
                            className="min-h-11 flex-1 sm:flex-initial"
                          >
                            <X data-icon="inline-start" />
                            Decline
                          </Button>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-base">
                  Sent Requests ({requests.outgoing.length})
                </CardTitle>
              </CardHeader>
              <CardContent>
                {requests.outgoing.length === 0 ? (
                  <p className="text-sm text-muted-foreground">
                    No pending outgoing requests.
                  </p>
                ) : (
                  <ul className="divide-y">
                    {requests.outgoing.map((req) => (
                      <li
                        key={req.id}
                        className="flex flex-col gap-3 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="flex items-center gap-3">
                          <UserAvatar
                            userId={req.counterpartUserId}
                            name={req.counterpartName}
                            image={req.counterpartImage}
                            size="md"
                          />
                          <div className="flex flex-col gap-1">
                            <p className="text-sm font-medium">
                              To: {req.counterpartName}
                            </p>
                            <p className="text-xs text-muted-foreground">
                              {formatRelationLabel(req)}
                            </p>
                          </div>
                        </div>
                        <Button
                          type="button"
                          variant="outline"
                          disabled={busyId === req.id}
                          onClick={() => void handleCancel(req.id)}
                          className="min-h-11 w-full sm:w-auto"
                        >
                          Cancel
                        </Button>
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>
          </div>
        </TabsContent>
      </Tabs>

      <Dialog
        open={selectedNode !== null}
        onOpenChange={(open) => {
          if (!open) setSelectedNodeId(null);
        }}
      >
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-md">
          {selectedNode && (
            <>
              <DialogHeader>
                <div className="flex items-center gap-3 pr-8">
                  <UserAvatar
                    userId={selectedNode.userId ?? selectedNode.id}
                    name={selectedNode.displayName}
                    image={selectedNode.image}
                    isPlaceholder={selectedNode.kind === "placeholder"}
                    size="lg"
                  />
                  <div className="flex flex-col gap-1">
                    <DialogTitle>{selectedNode.displayName}</DialogTitle>
                    <DialogDescription>
                      {selectedNode.kind === "user"
                        ? "Registered community member"
                        : "Unregistered family placeholder"}
                      {selectedNode.isDeceased ? " · Deceased" : ""}
                    </DialogDescription>
                  </div>
                </div>
              </DialogHeader>

              <div className="flex flex-col gap-4 text-sm">
                {(selectedNode.birthYear || selectedNode.deathYear) && (
                  <p className="text-muted-foreground">
                    {selectedNode.birthYear ? `Born ${selectedNode.birthYear}` : ""}
                    {selectedNode.birthYear && selectedNode.deathYear
                      ? " · "
                      : ""}
                    {selectedNode.deathYear
                      ? `Died ${selectedNode.deathYear}`
                      : ""}
                  </p>
                )}

                {selectedNode.notes && (
                  <p className="rounded-lg border bg-muted/30 p-3">
                    {selectedNode.notes}
                  </p>
                )}

                {selectedNode.phoneNumber ? (
                  <a
                    href={`tel:${selectedNode.phoneNumber}`}
                    className="inline-flex min-h-11 items-center gap-2 rounded-lg border px-3 font-mono hover:bg-muted/50"
                  >
                    <Phone className="size-4 text-primary" />
                    {selectedNode.phoneNumber}
                  </a>
                ) : (
                  selectedNode.kind === "user" && (
                    <p className="text-xs text-muted-foreground">
                      Phone number is private.
                    </p>
                  )
                )}

                <div className="flex flex-col gap-2 sm:flex-row">
                  {selectedNode.kind === "user" &&
                    selectedNode.userId &&
                    selectedNode.userId !== currentUserId && (
                      <Link
                        href={`/messages?to=${selectedNode.userId}`}
                        className={buttonVariants({
                          variant: "default",
                          className: "min-h-11 flex-1",
                        })}
                      >
                        Message
                      </Link>
                    )}
                  <Button
                    type="button"
                    variant="outline"
                    disabled={!selectedNode.canFocus}
                    aria-describedby={
                      !selectedNode.canFocus ? "focus-limit-note" : undefined
                    }
                    onClick={() => {
                      const targetId = selectedNode.id;
                      setSelectedNodeId(null);
                      setActiveTab("tree");
                      navigateTree(targetId, graph.maxDepth);
                    }}
                    className="min-h-11 flex-1"
                  >
                    <GitBranch data-icon="inline-start" />
                    Focus tree here
                  </Button>

                  {(selectedNode.userId === currentUserId ||
                    selectedNode.managedByUserId === currentUserId) && (
                    <Button
                      type="button"
                      onClick={() => {
                        const nextAnchor = {
                          id: selectedNode.id,
                          name: selectedNode.displayName,
                        };
                        setSelectedNodeId(null);
                        setAddAnchorNode(nextAnchor);
                      }}
                      className="min-h-11 flex-1"
                    >
                      Add relative
                    </Button>
                  )}
                </div>
                {!selectedNode.canFocus && (
                  <p
                    id="focus-limit-note"
                    className="text-xs text-muted-foreground"
                  >
                    Focusing is limited to relatives within 4 degrees of you.
                  </p>
                )}

                {selectedConnections.length > 0 && (
                  <div className="flex flex-col gap-2 border-t pt-3">
                    <p className="text-xs font-medium uppercase text-muted-foreground">
                      Connections
                    </p>
                    <ul className="flex flex-col gap-2">
                      {selectedConnections.map((conn) => (
                        <li
                          key={conn.id}
                          className="flex items-center justify-between gap-2 rounded-md border px-3 py-1.5"
                        >
                          <span className="truncate text-xs">{conn.label}</span>
                          {conn.canRemove && (
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              disabled={busyId === conn.id}
                              onClick={() => void handleRemoveEdge(conn.id)}
                              aria-label={`Remove connection ${conn.label}`}
                              className="min-h-11 min-w-11 text-muted-foreground hover:text-destructive"
                            >
                              <Trash2 />
                            </Button>
                          )}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {selectedNode.kind === "placeholder" &&
                  selectedNode.managedByUserId === currentUserId && (
                    <div className="flex flex-col gap-1.5 border-t pt-3">
                      <Button
                        type="button"
                        variant="destructive"
                        disabled={
                          selectedConnections.length > 1 ||
                          busyId === `delete:${selectedNode.id}`
                        }
                        onClick={() =>
                          void handleDeletePlaceholder(selectedNode.id)
                        }
                        className="min-h-11 w-full"
                      >
                        <Trash2 data-icon="inline-start" />
                        Delete unregistered relative
                      </Button>
                      {selectedConnections.length > 1 && (
                        <p className="text-xs text-muted-foreground">
                          Remove outer connections first before deleting this
                          relative.
                        </p>
                      )}
                    </div>
                  )}
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>

      {addAnchorNode && (
        <AddRelativeDialog
          anchorNodeId={addAnchorNode.id}
          anchorNodeName={addAnchorNode.name}
          controlledOpen={true}
          onControlledOpenChange={(nextOpen) => {
            if (!nextOpen) setAddAnchorNode(null);
          }}
          hideTrigger
        />
      )}
    </div>
  );
}
