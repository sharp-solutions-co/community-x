"use client";

import {
  Check,
  GitBranch,
  Phone,
  RotateCcw,
  Trash2,
  User,
  Users,
  X,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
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
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  cancelFamilyRequestAction,
  removeFamilyEdgeAction,
  respondToFamilyRequestAction,
} from "@/modules/family/actions";
import type {
  FamilyRequestDTO,
  FamilyTreeEdgeDTO,
  FamilyTreeGraphDTO,
  FamilyTreeNodeDTO,
} from "@/modules/family/queries";
import { AddRelativeDialog } from "./add-relative-dialog";

const depthItems: Record<string, string> = {
  "2": "2 degrees",
  "3": "3 degrees",
  "4": "4 degrees",
};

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
  requests,
  currentUserId,
}: {
  graph: FamilyTreeGraphDTO;
  requests: {
    incoming: FamilyRequestDTO[];
    outgoing: FamilyRequestDTO[];
  };
  currentUserId: string;
}) {
  const router = useRouter();
  const [selectedNode, setSelectedNode] = useState<FamilyTreeNodeDTO | null>(
    null
  );
  const [busyId, setBusyId] = useState<string | null>(null);

  const generations = useMemo(
    () => computeGenerationTiers(graph.focalNodeId, graph.nodes, graph.edges),
    [graph.focalNodeId, graph.nodes, graph.edges]
  );

  const focalNode =
    graph.nodes.find((n) => n.id === graph.focalNodeId) ?? graph.nodes[0];

  const selectedEdges = useMemo(() => {
    if (!selectedNode) return [];
    return graph.edges.filter(
      (e) =>
        e.fromNodeId === selectedNode.id || e.toNodeId === selectedNode.id
    );
  }, [selectedNode, graph.edges]);

  const nodeMap = useMemo(
    () => new Map(graph.nodes.map((n) => [n.id, n])),
    [graph.nodes]
  );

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
        return;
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
      toast.success("Connection removed.");
      setSelectedNode(null);
      router.refresh();
    } catch {
      toast.error("Could not remove connection.");
    } finally {
      setBusyId(null);
    }
  }

  const pendingTotal = requests.incoming.length;

  return (
    <div className="flex flex-col gap-6">
      <Card>
        <CardHeader className="gap-3">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-col gap-1">
              <CardTitle className="text-xl sm:text-2xl">
                <h1>Family Tree</h1>
              </CardTitle>
              <CardDescription>
                Connected relatives up to {graph.maxDepth} degrees. Private phone
                numbers are shared within your approved family graph.
              </CardDescription>
            </div>

            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <Select
                value={String(graph.maxDepth)}
                items={depthItems}
                onValueChange={(value) => {
                  if (value) navigateTree(graph.focalNodeId, Number(value));
                }}
              >
                <SelectTrigger
                  aria-label="Tree depth"
                  className="min-h-11 w-full text-base sm:w-36 sm:text-sm"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    <SelectItem value="2">2 degrees</SelectItem>
                    <SelectItem value="3">3 degrees</SelectItem>
                    <SelectItem value="4">4 degrees</SelectItem>
                  </SelectGroup>
                </SelectContent>
              </Select>

              {focalNode &&
                (focalNode.userId === currentUserId ||
                  focalNode.managedByUserId === currentUserId) && (
                  <AddRelativeDialog
                    anchorNodeId={focalNode.id}
                    anchorNodeName={focalNode.displayName}
                  />
                )}
            </div>
          </div>

          {graph.focalNodeId !== graph.viewerNodeId && (
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="secondary">
                Focused on: {focalNode?.displayName}
              </Badge>
              <Button
                type="button"
                variant="outline"
                onClick={() => navigateTree(graph.viewerNodeId, graph.maxDepth)}
                className="min-h-11"
              >
                <RotateCcw data-icon="inline-start" />
                Back to my tree
              </Button>
            </div>
          )}
        </CardHeader>
      </Card>

      <Tabs defaultValue="tree">
        <TabsList className="group-data-horizontal/tabs:h-auto w-full justify-start gap-1 overflow-x-auto p-1">
          <TabsTrigger value="tree" className="min-h-11 shrink-0 gap-1.5 px-3">
            <GitBranch className="size-4" />
            Tree View
          </TabsTrigger>
          <TabsTrigger
            value="directory"
            className="min-h-11 shrink-0 gap-1.5 px-3"
          >
            <Users className="size-4" />
            Directory ({graph.nodes.length})
          </TabsTrigger>
          <TabsTrigger
            value="requests"
            className="min-h-11 shrink-0 gap-1.5 px-3"
          >
            Requests
            {pendingTotal > 0 && (
              <Badge variant="default">{pendingTotal}</Badge>
            )}
          </TabsTrigger>
        </TabsList>

        <TabsContent value="tree" className="pt-3">
          <div className="flex flex-col gap-5">
            {generations.map((gen) => (
              <section
                key={gen.tier}
                aria-label={gen.label}
                className="flex flex-col gap-3 rounded-xl border bg-card p-4"
              >
                <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
                  {gen.label}
                </h2>
                <div className="flex snap-x gap-3 overflow-x-auto pb-1 sm:flex-wrap sm:overflow-visible">
                  {gen.nodes.map((node) => {
                    const isFocal = node.id === graph.focalNodeId;
                    return (
                      <button
                        key={node.id}
                        type="button"
                        onClick={() => setSelectedNode(node)}
                        className={`flex min-h-16 min-w-48 shrink-0 snap-start flex-col items-start justify-between gap-2 rounded-lg border p-3 text-left transition-colors hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:min-w-52 ${
                          isFocal ? "border-primary bg-primary/5" : ""
                        }`}
                      >
                        <div className="flex w-full items-center justify-between gap-2">
                          <span className="truncate font-medium text-foreground">
                            {node.displayName}
                          </span>
                          <Badge variant="outline" className="shrink-0 text-[11px]">
                            {node.depth === 0 ? "Focus" : `${node.depth}°`}
                          </Badge>
                        </div>

                        <div className="flex flex-wrap gap-1.5">
                          {node.kind === "placeholder" && (
                            <Badge variant="secondary" className="text-[11px]">
                              Unregistered
                            </Badge>
                          )}
                          {node.isDeceased && (
                            <Badge variant="outline" className="text-[11px]">
                              Deceased
                            </Badge>
                          )}
                          {node.phoneNumber && (
                            <span className="inline-flex items-center gap-1 font-mono text-xs text-muted-foreground">
                              <Phone className="size-3" />
                              {node.phoneNumber}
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
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {graph.nodes.map((node) => (
              <Card key={node.id}>
                <CardContent className="flex flex-col gap-3 pt-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate font-medium">{node.displayName}</p>
                      <p className="text-xs text-muted-foreground">
                        {node.depth === 0
                          ? "Focused person"
                          : `${node.depth} degree${node.depth > 1 ? "s" : ""} away`}
                        {node.birthYear ? ` · b. ${node.birthYear}` : ""}
                        {node.deathYear ? ` – d. ${node.deathYear}` : ""}
                      </p>
                    </div>
                    <Badge variant="outline">
                      {node.kind === "user" ? "Member" : "Placeholder"}
                    </Badge>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {node.phoneNumber && (
                      <a
                        href={`tel:${node.phoneNumber}`}
                        className="inline-flex min-h-11 items-center gap-1.5 rounded-md border px-3 text-sm font-mono hover:bg-muted/50"
                      >
                        <Phone className="size-3.5" />
                        {node.phoneNumber}
                      </a>
                    )}
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => setSelectedNode(node)}
                      className="min-h-11"
                    >
                      <User data-icon="inline-start" />
                      Details
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))}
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
                  <ul className="flex flex-col gap-3">
                    {requests.incoming.map((req) => (
                      <li
                        key={req.id}
                        className="flex flex-col gap-3 rounded-lg border p-3.5 sm:flex-row sm:items-center sm:justify-between"
                      >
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
                  <ul className="flex flex-col gap-3">
                    {requests.outgoing.map((req) => (
                      <li
                        key={req.id}
                        className="flex flex-col gap-3 rounded-lg border p-3.5 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="flex flex-col gap-1">
                          <p className="text-sm font-medium">
                            To: {req.counterpartName}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {formatRelationLabel(req)}
                          </p>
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
          if (!open) setSelectedNode(null);
        }}
      >
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-md">
          {selectedNode && (
            <>
              <DialogHeader>
                <DialogTitle className="pr-10">
                  {selectedNode.displayName}
                </DialogTitle>
                <DialogDescription>
                  {selectedNode.kind === "user"
                    ? "Registered community member"
                    : "Unregistered family placeholder"}
                  {selectedNode.isDeceased ? " · Deceased" : ""}
                </DialogDescription>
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
                  <Button
                    type="button"
                    variant="outline"
                    disabled={!selectedNode.canFocus}
                    aria-describedby={
                      !selectedNode.canFocus ? "focus-limit-note" : undefined
                    }
                    onClick={() => {
                      const targetId = selectedNode.id;
                      setSelectedNode(null);
                      navigateTree(targetId, graph.maxDepth);
                    }}
                    className="min-h-11 flex-1"
                  >
                    <GitBranch data-icon="inline-start" />
                    Focus tree here
                  </Button>

                  {(selectedNode.userId === currentUserId ||
                    selectedNode.managedByUserId === currentUserId) && (
                    <AddRelativeDialog
                      anchorNodeId={selectedNode.id}
                      anchorNodeName={selectedNode.displayName}
                      triggerLabel="Add relative"
                      triggerVariant="default"
                    />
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

                {selectedEdges.length > 0 && (
                  <div className="flex flex-col gap-2 border-t pt-3">
                    <p className="text-xs font-medium uppercase text-muted-foreground">
                      Connections
                    </p>
                    <ul className="flex flex-col gap-2">
                      {selectedEdges.map((edge) => {
                        const otherId =
                          edge.fromNodeId === selectedNode.id
                            ? edge.toNodeId
                            : edge.fromNodeId;
                        const other = nodeMap.get(otherId);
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

                        return (
                          <li
                            key={edge.id}
                            className="flex items-center justify-between gap-2 rounded-md border px-3 py-1.5"
                          >
                            <span className="truncate text-xs">{label}</span>
                            {canRemove && (
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                disabled={busyId === edge.id}
                                onClick={() => void handleRemoveEdge(edge.id)}
                                aria-label={`Remove connection ${label}`}
                                className="min-h-11 min-w-11 text-muted-foreground hover:text-destructive"
                              >
                                <Trash2 />
                              </Button>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                )}
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
