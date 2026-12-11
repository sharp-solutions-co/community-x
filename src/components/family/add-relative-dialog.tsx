"use client";

import { AlertCircle, Search, UserPlus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { UserAvatar } from "@/components/user-avatar";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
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
import {
  addPlaceholderRelativeAction,
  requestMemberConnectionAction,
} from "@/modules/family/actions";
import type { MemberSearchResultDTO } from "@/modules/family/queries";
import type { FamilyGender, RelativeRole } from "@/modules/family/schemas";

const relationshipItems: Record<RelativeRole, string> = {
  parent: "Parent",
  child: "Child",
  spouse: "Spouse",
  sibling: "Sibling",
};

const genderItems: Record<FamilyGender, string> = {
  unknown: "Prefer not to say",
  female: "Female",
  male: "Male",
  other: "Other",
};

export function AddRelativeDialog({
  anchorNodeId,
  anchorNodeName,
  triggerLabel = "Add relative",
  triggerVariant = "default",
  controlledOpen,
  onControlledOpenChange,
  hideTrigger = false,
}: {
  anchorNodeId: string;
  anchorNodeName: string;
  triggerLabel?: string;
  triggerVariant?: "default" | "outline";
  controlledOpen?: boolean;
  onControlledOpenChange?: (open: boolean) => void;
  hideTrigger?: boolean;
}) {
  const router = useRouter();
  const searchGenerationRef = useRef(0);
  const searchAbortRef = useRef<AbortController | null>(null);
  const [internalOpen, setInternalOpen] = useState(false);
  const open = controlledOpen !== undefined ? controlledOpen : internalOpen;
  const setOpen = (next: boolean) => {
    if (onControlledOpenChange) {
      onControlledOpenChange(next);
    } else {
      setInternalOpen(next);
    }
  };
  const [mode, setMode] = useState<"member" | "placeholder">("member");
  const [relationship, setRelationship] = useState<RelativeRole>("parent");

  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<MemberSearchResultDTO[]>(
    []
  );
  const [searching, setSearching] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);
  const [selectedMemberId, setSelectedMemberId] = useState<string>("");
  const [requestMessage, setRequestMessage] = useState("");

  const [displayName, setDisplayName] = useState("");
  const [gender, setGender] = useState<FamilyGender>("unknown");
  const [birthYear, setBirthYear] = useState("");
  const [isDeceased, setIsDeceased] = useState(false);
  const [deathYear, setDeathYear] = useState("");
  const [notes, setNotes] = useState("");

  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const hasValidSelection = searchResults.some(
    (member) => member.id === selectedMemberId
  );

  useEffect(() => {
    return () => {
      searchAbortRef.current?.abort();
    };
  }, []);

  function handleOpenChange(nextOpen: boolean) {
    if (!nextOpen) {
      searchGenerationRef.current += 1;
      searchAbortRef.current?.abort();
      searchAbortRef.current = null;
      setSearching(false);
      setHasSearched(false);
      setError(null);
      setFieldErrors({});
    }
    setOpen(nextOpen);
  }

  async function handleSearch() {
    const generation = ++searchGenerationRef.current;
    searchAbortRef.current?.abort();
    const trimmed = searchQuery.trim();

    if (trimmed.length < 2) {
      searchAbortRef.current = null;
      setSearching(false);
      setHasSearched(false);
      setSearchResults([]);
      setSelectedMemberId("");
      setError("Enter at least 2 characters or a phone number to search.");
      return;
    }

    const controller = new AbortController();
    searchAbortRef.current = controller;

    setError(null);
    setHasSearched(false);
    setSelectedMemberId("");
    setSearching(true);
    try {
      const res = await fetch(
        `/api/family/members?q=${encodeURIComponent(trimmed)}`,
        {
          signal: controller.signal,
          cache: "no-store",
        }
      );
      const json = (await res.json()) as {
        items?: MemberSearchResultDTO[];
        error?: string;
      };
      if (generation !== searchGenerationRef.current) return;
      if (!res.ok) {
        setSearchResults([]);
        setHasSearched(false);
        setError(json.error ?? "Could not search members.");
        return;
      }
      setSearchResults(json.items ?? []);
      setHasSearched(true);
    } catch (err: unknown) {
      if (
        (err instanceof DOMException && err.name === "AbortError") ||
        generation !== searchGenerationRef.current
      ) {
        return;
      }
      setSearchResults([]);
      setHasSearched(false);
      setError("Could not search members right now.");
    } finally {
      if (generation === searchGenerationRef.current) {
        searchAbortRef.current = null;
        setSearching(false);
      }
    }
  }

  async function handleSubmitMember(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    if (!hasValidSelection) {
      setError("Select a community member from the search results.");
      return;
    }

    setError(null);
    setPending(true);
    try {
      const result = await requestMemberConnectionAction({
        anchorNodeId,
        targetUserId: selectedMemberId,
        relationship,
        message: requestMessage,
      });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      toast.success("Family connection request sent.");
      setOpen(false);
      setSearchQuery("");
      setSearchResults([]);
      setHasSearched(false);
      setSelectedMemberId("");
      setRequestMessage("");
      router.refresh();
    } catch {
      setError("Could not send request.");
    } finally {
      setPending(false);
    }
  }

  async function handleSubmitPlaceholder(
    event: React.FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();
    if (pending) return;

    setError(null);
    setFieldErrors({});
    setPending(true);
    try {
      const result = await addPlaceholderRelativeAction({
        anchorNodeId,
        relationship,
        displayName,
        gender,
        birthYear: birthYear ? Number(birthYear) : null,
        isDeceased,
        deathYear: isDeceased && deathYear ? Number(deathYear) : null,
        notes,
      });
      if (!result.ok) {
        setError(result.error);
        setFieldErrors(result.fieldErrors ?? {});
        return;
      }
      toast.success("Relative added to your family tree.");
      setOpen(false);
      setDisplayName("");
      setBirthYear("");
      setIsDeceased(false);
      setDeathYear("");
      setNotes("");
      setFieldErrors({});
      router.refresh();
    } catch {
      setError("Could not add relative.");
    } finally {
      setPending(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      {!hideTrigger && (
        <DialogTrigger
          render={
            <Button variant={triggerVariant} className="min-h-11 w-full sm:w-auto">
              <UserPlus data-icon="inline-start" />
              {triggerLabel}
            </Button>
          }
        />
      )}

      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Add relative to {anchorNodeName}</DialogTitle>
          <DialogDescription>
            Connect a registered member (requires approval) or add an unregistered
            relative (newborn, elder, or deceased ancestor).
          </DialogDescription>
        </DialogHeader>

        {error && (
          <Alert variant="destructive">
            <AlertCircle />
            <AlertTitle>Action needed</AlertTitle>
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

        <Field>
          <FieldLabel htmlFor="family-rel-type">
            Relationship to {anchorNodeName}
          </FieldLabel>
          <Select
            value={relationship}
            items={relationshipItems}
            onValueChange={(v) => {
              if (v) setRelationship(v as RelativeRole);
            }}
          >
            <SelectTrigger
              id="family-rel-type"
              className="min-h-11 w-full text-base sm:text-sm"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                <SelectItem value="parent">Parent</SelectItem>
                <SelectItem value="child">Child</SelectItem>
                <SelectItem value="spouse">Spouse</SelectItem>
                <SelectItem value="sibling">Sibling</SelectItem>
              </SelectGroup>
            </SelectContent>
          </Select>
        </Field>

        <Tabs
          value={mode}
          onValueChange={(v) => {
            setError(null);
            setMode(v as "member" | "placeholder");
          }}
        >
          <TabsList className="group-data-horizontal/tabs:h-auto w-full p-1">
            <TabsTrigger value="member" className="min-h-11 flex-1">
              Registered member
            </TabsTrigger>
            <TabsTrigger value="placeholder" className="min-h-11 flex-1">
              Unregistered person
            </TabsTrigger>
          </TabsList>

          <TabsContent value="member" className="pt-2">
            <form onSubmit={handleSubmitMember} className="flex flex-col gap-4">
              <Field>
                <FieldLabel htmlFor="member-search">
                  Search by name or exact phone
                </FieldLabel>
                <div className="flex gap-2">
                  <Input
                    id="member-search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        void handleSearch();
                      }
                    }}
                    placeholder="Name or +14155550100"
                    className="min-h-11 text-base sm:text-sm"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    disabled={searching}
                    onClick={() => void handleSearch()}
                    className="min-h-11 shrink-0"
                  >
                    <Search data-icon="inline-start" />
                    {searching ? "..." : "Find"}
                  </Button>
                </div>
              </Field>

              {hasSearched && searchResults.length === 0 && !searching && !error && (
                <p className="text-sm text-muted-foreground">
                  No matching community members found.
                </p>
              )}

              {searchResults.length > 0 && (
                <ul className="flex flex-col gap-2">
                  {searchResults.map((member) => {
                    const selected = selectedMemberId === member.id;
                    return (
                      <li key={member.id}>
                        <button
                          type="button"
                          onClick={() => setSelectedMemberId(member.id)}
                          className={`flex min-h-12 w-full items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left text-sm transition-colors ${
                            selected
                              ? "border-primary bg-primary/5 font-medium"
                              : "hover:bg-muted/50"
                          }`}
                        >
                          <span className="flex min-w-0 items-center gap-2.5">
                            <UserAvatar
                              userId={member.id}
                              name={member.name}
                              image={member.image}
                              size="sm"
                            />
                            <span className="truncate">{member.name}</span>
                          </span>
                          <Badge variant="outline">{member.role}</Badge>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}

              <Field>
                <FieldLabel htmlFor="member-req-msg">
                  Optional note
                </FieldLabel>
                <Input
                  id="member-req-msg"
                  value={requestMessage}
                  onChange={(e) => setRequestMessage(e.target.value)}
                  placeholder="Hi, adding you to our family tree"
                  className="min-h-11 text-base sm:text-sm"
                />
              </Field>

              <Button
                type="submit"
                disabled={pending || !hasValidSelection}
                className="min-h-11 w-full"
              >
                {pending ? "Sending request..." : "Send connection request"}
              </Button>
            </form>
          </TabsContent>

          <TabsContent value="placeholder" className="pt-2">
            <form
              onSubmit={handleSubmitPlaceholder}
              className="flex flex-col gap-4"
            >
              <FieldGroup>
                <Field data-invalid={Boolean(fieldErrors.displayName)}>
                  <FieldLabel htmlFor="placeholder-name">Full name</FieldLabel>
                  <Input
                    id="placeholder-name"
                    value={displayName}
                    onChange={(e) => {
                      setDisplayName(e.target.value);
                      setFieldErrors((prev) => ({ ...prev, displayName: "" }));
                    }}
                    aria-invalid={Boolean(fieldErrors.displayName)}
                    aria-describedby={
                      fieldErrors.displayName
                        ? "placeholder-name-error"
                        : undefined
                    }
                    placeholder="e.g. Ramesh Patel"
                    className="min-h-11 text-base sm:text-sm"
                    required
                  />
                  {fieldErrors.displayName && (
                    <FieldError id="placeholder-name-error">
                      {fieldErrors.displayName}
                    </FieldError>
                  )}
                </Field>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <Field>
                    <FieldLabel htmlFor="placeholder-gender">Gender</FieldLabel>
                    <Select
                      value={gender}
                      items={genderItems}
                      onValueChange={(v) => {
                        if (v) setGender(v as FamilyGender);
                      }}
                    >
                      <SelectTrigger
                        id="placeholder-gender"
                        className="min-h-11 w-full text-base sm:text-sm"
                      >
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectGroup>
                          <SelectItem value="unknown">
                            Prefer not to say
                          </SelectItem>
                          <SelectItem value="female">Female</SelectItem>
                          <SelectItem value="male">Male</SelectItem>
                          <SelectItem value="other">Other</SelectItem>
                        </SelectGroup>
                      </SelectContent>
                    </Select>
                  </Field>

                  <Field data-invalid={Boolean(fieldErrors.birthYear)}>
                    <FieldLabel htmlFor="placeholder-birth">
                      Birth year (optional)
                    </FieldLabel>
                    <Input
                      id="placeholder-birth"
                      type="number"
                      min={1800}
                      max={2100}
                      value={birthYear}
                      onChange={(e) => {
                        setBirthYear(e.target.value);
                        setFieldErrors((prev) => ({ ...prev, birthYear: "" }));
                      }}
                      aria-invalid={Boolean(fieldErrors.birthYear)}
                      aria-describedby={
                        fieldErrors.birthYear
                          ? "placeholder-birth-error"
                          : undefined
                      }
                      placeholder="1952"
                      className="min-h-11 text-base sm:text-sm"
                    />
                    {fieldErrors.birthYear && (
                      <FieldError id="placeholder-birth-error">
                        {fieldErrors.birthYear}
                      </FieldError>
                    )}
                  </Field>
                </div>

                <Field
                  orientation="horizontal"
                  className="rounded-lg border p-3.5"
                >
                  <Checkbox
                    id="placeholder-deceased"
                    checked={isDeceased}
                    onCheckedChange={(checked) => {
                      setIsDeceased(Boolean(checked));
                      setFieldErrors((prev) => ({ ...prev, deathYear: "" }));
                    }}
                  />
                  <FieldContent>
                    <FieldLabel htmlFor="placeholder-deceased">
                      Deceased relative
                    </FieldLabel>
                    <FieldDescription>
                      Mark if this person has passed away.
                    </FieldDescription>
                  </FieldContent>
                </Field>

                {isDeceased && (
                  <Field data-invalid={Boolean(fieldErrors.deathYear)}>
                    <FieldLabel htmlFor="placeholder-death">
                      Death year (optional)
                    </FieldLabel>
                    <Input
                      id="placeholder-death"
                      type="number"
                      min={1800}
                      max={2100}
                      value={deathYear}
                      onChange={(e) => {
                        setDeathYear(e.target.value);
                        setFieldErrors((prev) => ({ ...prev, deathYear: "" }));
                      }}
                      aria-invalid={Boolean(fieldErrors.deathYear)}
                      aria-describedby={
                        fieldErrors.deathYear
                          ? "placeholder-death-error"
                          : undefined
                      }
                      placeholder="2020"
                      className="min-h-11 text-base sm:text-sm"
                    />
                    {fieldErrors.deathYear && (
                      <FieldError id="placeholder-death-error">
                        {fieldErrors.deathYear}
                      </FieldError>
                    )}
                  </Field>
                )}

                <Field data-invalid={Boolean(fieldErrors.notes)}>
                  <FieldLabel htmlFor="placeholder-notes">
                    Notes (optional)
                  </FieldLabel>
                  <Textarea
                    id="placeholder-notes"
                    value={notes}
                    onChange={(e) => {
                      setNotes(e.target.value);
                      setFieldErrors((prev) => ({ ...prev, notes: "" }));
                    }}
                    aria-invalid={Boolean(fieldErrors.notes)}
                    aria-describedby={
                      fieldErrors.notes ? "placeholder-notes-error" : undefined
                    }
                    rows={2}
                    placeholder="Paternal grandfather, village name, etc."
                    className="text-base sm:text-sm"
                  />
                  {fieldErrors.notes && (
                    <FieldError id="placeholder-notes-error">
                      {fieldErrors.notes}
                    </FieldError>
                  )}
                </Field>
              </FieldGroup>

              <Button type="submit" disabled={pending} className="min-h-11 w-full">
                {pending ? "Adding..." : "Add to family tree"}
              </Button>
            </form>
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}
