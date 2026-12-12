"use client";

import { useQueryClient } from "@tanstack/react-query";
import { AlertCircle, FileText, Paperclip, Plus, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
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
  FieldLegend,
  FieldSeparator,
  FieldSet,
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
import { Textarea } from "@/components/ui/textarea";
import {
  formatMediaBytes,
  MediaPreviewDialog,
  type MediaPreviewItem,
} from "@/components/media/media-preview-dialog";
import { createPostAction } from "@/modules/feed/actions";
import { requiresModeratorApprovalForPost } from "@/modules/feed/policy";
import type { CreatePostFormInput, PostType } from "@/modules/feed/schemas";

const postTypeItems: Record<string, string> = {
  general: "Post (Text / Image)",
  job: "Job (Hiring / Seeking)",
  matrimonial: "Matrimonial",
  event: "Event (Official)",
  news: "News (Official)",
  newborn: "Newborn Announcement",
  obituary: "Obituary Notice",
};

const typeDescriptions: Record<PostType, string> = {
  general: "Write a message, attach a photo or PDF, or both.",
  job: "Share an opening or let people know you're looking for work.",
  matrimonial: "Share a profile. Only adults with their consent.",
  event: "Announce a community event.",
  news: "Share official community news.",
  newborn: "Welcome a new arrival.",
  obituary: "Share a remembrance and service details.",
};

const titlePlaceholders: Record<Exclude<PostType, "general">, string> = {
  job: "e.g. Hiring a part-time accountant",
  matrimonial: "e.g. Seeking a match in Seattle",
  event: "e.g. Annual community picnic",
  news: "e.g. Community center winter hours",
  newborn: "e.g. Welcome, baby Riya",
  obituary: "e.g. In loving memory of ...",
};

const jobIntentItems: Record<string, string> = {
  hiring: "Hiring",
  seeking: "Looking for work",
};

const workModeItems: Record<string, string> = {
  onsite: "On-site",
  remote: "Remote",
  hybrid: "Hybrid",
};

const employmentTypeItems: Record<string, string> = {
  full_time: "Full time",
  part_time: "Part time",
  contract: "Contract",
  freelance: "Freelance",
  internship: "Internship",
};

const lookingForItems: Record<string, string> = {
  bride: "Bride",
  groom: "Groom",
};

const postedForItems: Record<string, string> = {
  self: "Self",
  son: "Son",
  daughter: "Daughter",
  sibling: "Sibling",
  relative: "Relative",
};

const maritalStatusItems: Record<string, string> = {
  never_married: "Never married",
  divorced: "Divorced",
  widowed: "Widowed",
};

type UploadedAttachment = {
  receipt: string;
  kind: "image" | "pdf";
  originalName: string;
  byteSize: number;
  previewUrl: string | null;
};

function FormSection({
  legend,
  description,
  children,
}: {
  legend: string;
  description: string;
  children: React.ReactNode;
}) {
  return (
    <FieldSet>
      <FieldLegend variant="label">{legend}</FieldLegend>
      <FieldDescription>{description}</FieldDescription>
      <FieldGroup>{children}</FieldGroup>
    </FieldSet>
  );
}

export function PostComposerDialog({
  canPublishOfficial,
  trigger,
  open: controlledOpen,
  onOpenChange: controlledOnOpenChange,
  initialType,
}: {
  canPublishOfficial: boolean;
  trigger?: React.ReactElement;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  initialType?: PostType;
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const uploadingRef = useRef(false);
  const mountedRef = useRef(true);
  const sessionGenRef = useRef(0);
  const previewUrlsRef = useRef<Set<string>>(new Set());
  const [internalOpen, setInternalOpen] = useState(false);
  const isControlled = controlledOpen !== undefined;
  const open = isControlled ? controlledOpen : internalOpen;
  const setOpen = (next: boolean) => {
    if (!isControlled) {
      setInternalOpen(next);
    }
    controlledOnOpenChange?.(next);
  };
  const [type, setType] = useState<PostType>(initialType ?? "general");
  const [prevOpen, setPrevOpen] = useState(open);
  if (open !== prevOpen) {
    setPrevOpen(open);
    if (open && initialType) {
      setType(initialType);
    }
  }
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [attachments, setAttachments] = useState<UploadedAttachment[]>([]);
  const [uploadingFiles, setUploadingFiles] = useState(false);
  const [previewIndex, setPreviewIndex] = useState<number | null>(null);

  const [jobIntent, setJobIntent] = useState<"hiring" | "seeking">("hiring");
  const [companyOrPerson, setCompanyOrPerson] = useState("");
  const [jobLocation, setJobLocation] = useState("");
  const [workMode, setWorkMode] = useState<"onsite" | "remote" | "hybrid">("onsite");
  const [employmentType, setEmploymentType] = useState<
    "full_time" | "part_time" | "contract" | "freelance" | "internship"
  >("full_time");
  const [compensation, setCompensation] = useState("");
  const [contactNote, setContactNote] = useState("");

  const [startsAt, setStartsAt] = useState("");
  const [endsAt, setEndsAt] = useState("");
  const [venue, setVenue] = useState("");

  const [lookingFor, setLookingFor] = useState<"bride" | "groom">("bride");
  const [postedFor, setPostedFor] = useState<
    "self" | "son" | "daughter" | "sibling" | "relative"
  >("self");
  const [age, setAge] = useState("");
  const [maritalStatus, setMaritalStatus] = useState<
    "never_married" | "divorced" | "widowed"
  >("never_married");
  const [city, setCity] = useState("");
  const [education, setEducation] = useState("");
  const [occupation, setOccupation] = useState("");
  const [preferences, setPreferences] = useState("");
  const [adultConsentConfirmed, setAdultConsentConfirmed] = useState(false);

  const [honoreeName, setHonoreeName] = useState("");
  const [familyName, setFamilyName] = useState("");
  const [eventDate, setEventDate] = useState("");
  const [lifeLocation, setLifeLocation] = useState("");
  const [memorialDetails, setMemorialDetails] = useState("");

  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    mountedRef.current = true;
    const activeUrls = previewUrlsRef.current;
    return () => {
      mountedRef.current = false;
      for (const url of activeUrls) {
        URL.revokeObjectURL(url);
      }
      activeUrls.clear();
    };
  }, []);

  function revokePreviewUrl(url: string | null | undefined) {
    if (!url) return;
    URL.revokeObjectURL(url);
    previewUrlsRef.current.delete(url);
  }

  function resetForm() {
    sessionGenRef.current += 1;
    setTitle("");
    setBody("");
    setCompanyOrPerson("");
    setJobLocation("");
    setCompensation("");
    setContactNote("");
    setStartsAt("");
    setEndsAt("");
    setVenue("");
    setAge("");
    setCity("");
    setEducation("");
    setOccupation("");
    setPreferences("");
    setAdultConsentConfirmed(false);
    setHonoreeName("");
    setFamilyName("");
    setEventDate("");
    setLifeLocation("");
    setMemorialDetails("");
    for (const item of attachments) {
      revokePreviewUrl(item.previewUrl);
    }
    setAttachments([]);
    setPreviewIndex(null);
    setError(null);
    setFieldErrors({});
  }

  async function handleFilePick(event: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? []);
    event.target.value = "";
    if (files.length === 0 || uploadingRef.current || uploadingFiles || pending) {
      return;
    }

    const remaining = 4 - attachments.length;
    if (remaining <= 0) {
      toast.error("Maximum 4 attachments allowed.");
      return;
    }

    const toUpload = files.slice(0, remaining);
    if (files.length > remaining) {
      toast.info(`Only ${remaining} more attachment(s) can be added.`);
    }

    const uploadGen = sessionGenRef.current;
    uploadingRef.current = true;
    setUploadingFiles(true);
    try {
      for (const file of toUpload) {
        if (!mountedRef.current || uploadGen !== sessionGenRef.current) {
          return;
        }
        const formData = new FormData();
        formData.set("file", file);
        formData.set("scope", "post");
        const res = await fetch("/api/media/upload", {
          method: "POST",
          body: formData,
        });
        const data = (await res.json()) as {
          error?: string;
          receipt?: string;
          kind?: "image" | "pdf";
          originalName?: string;
          byteSize?: number;
        };

        if (!mountedRef.current || uploadGen !== sessionGenRef.current) {
          return;
        }

        if (!res.ok || !data.receipt || !data.kind) {
          toast.error(data.error ?? `Failed to upload ${file.name}.`);
          continue;
        }

        const previewUrl = URL.createObjectURL(file);
        previewUrlsRef.current.add(previewUrl);

        setAttachments((prev) => [
          ...prev,
          {
            receipt: data.receipt!,
            kind: data.kind!,
            originalName: data.originalName ?? file.name,
            byteSize: data.byteSize ?? file.size,
            previewUrl,
          },
        ]);
      }
    } catch {
      if (mountedRef.current && uploadGen === sessionGenRef.current) {
        toast.error("Could not upload one or more files.");
      }
    } finally {
      uploadingRef.current = false;
      if (mountedRef.current) {
        setUploadingFiles(false);
      }
    }
  }

  function removeAttachment(index: number) {
    setAttachments((prev) => {
      const target = prev[index];
      revokePreviewUrl(target?.previewUrl);
      return prev.filter((_, i) => i !== index);
    });
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || uploadingFiles) return;
    setError(null);
    setFieldErrors({});
    setPending(true);

    const attachmentReceipts = attachments.map((att) => att.receipt);

    let payload: CreatePostFormInput;
    if (type === "general") {
      payload = {
        type: "general",
        title: "",
        body,
        externalUrl: "",
        attachmentReceipts,
      };
    } else if (type === "job") {
      payload = {
        type: "job",
        title,
        body,
        externalUrl: "",
        attachmentReceipts,
        intent: jobIntent,
        companyOrPerson,
        location: jobLocation,
        workMode,
        employmentType,
        compensation,
        contactNote,
      };
    } else if (type === "event") {
      const toIso = (value: string) => {
        const trimmed = value.trim();
        if (!trimmed) return "";
        const parsed = new Date(trimmed);
        return Number.isNaN(parsed.getTime()) ? trimmed : parsed.toISOString();
      };
      payload = {
        type: "event",
        title,
        body,
        attachmentReceipts,
        startsAt: toIso(startsAt),
        endsAt: toIso(endsAt),
        venue,
        externalUrl: "",
        isPinned: false,
      };
    } else if (type === "news") {
      payload = {
        type: "news",
        title,
        body,
        attachmentReceipts,
        externalUrl: "",
        isPinned: false,
      };
    } else if (type === "matrimonial") {
      payload = {
        type: "matrimonial",
        title,
        body,
        externalUrl: "",
        attachmentReceipts,
        lookingFor,
        postedFor,
        age: Number(age),
        maritalStatus,
        city,
        education,
        occupation,
        preferences,
        adultConsentConfirmed: adultConsentConfirmed as true,
      };
    } else {
      payload = {
        type,
        title,
        body,
        externalUrl: "",
        attachmentReceipts,
        honoreeName,
        familyName,
        eventDate,
        location: lifeLocation,
        memorialDetails,
      };
    }

    try {
      const result = await createPostAction(payload);

      if (!result.ok) {
        setError(result.error);
        setFieldErrors(result.fieldErrors ?? {});
        return;
      }

      toast.success(
        result.status === "pending"
          ? "Submitted for moderator approval."
          : "Post published.",
        result.status === "pending"
          ? {
              action: {
                label: "View pending post",
                onClick: () => router.push(`/posts/${result.postId}`),
              },
            }
          : undefined
      );
      resetForm();
      setOpen(false);
      await queryClient.invalidateQueries({ queryKey: ["posts"] });
      router.refresh();
    } catch {
      setError("Unable to publish your post right now. Please try again.");
    } finally {
      setPending(false);
    }
  }

  const isGeneral = type === "general";
  const needsModeratorApproval = requiresModeratorApprovalForPost(
    type,
    canPublishOfficial ? "MODERATOR" : "USER"
  );

  const titleField = !isGeneral && (
    <Field data-invalid={Boolean(fieldErrors.title)}>
      <FieldLabel htmlFor="post-title">Title</FieldLabel>
      <Input
        id="post-title"
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        placeholder={titlePlaceholders[type]}
        aria-invalid={Boolean(fieldErrors.title)}
        className="min-h-11 text-base sm:text-sm"
        required
      />
      {fieldErrors.title && <FieldError>{fieldErrors.title}</FieldError>}
    </Field>
  );

  const messageField = (
    <Field data-invalid={Boolean(fieldErrors.body)}>
      <FieldLabel htmlFor="post-body">
        {isGeneral ? "Message" : "Details"}
      </FieldLabel>
      <Textarea
        id="post-body"
        value={body}
        onChange={(e) => setBody(e.target.value)}
        rows={isGeneral ? 5 : 4}
        placeholder={
          isGeneral
            ? "What's on your mind?"
            : "Write the full announcement or description..."
        }
        aria-invalid={Boolean(fieldErrors.body)}
        className="text-base sm:text-sm"
        required={!isGeneral}
      />
      {!isGeneral && (
        <FieldDescription>At least 10 characters.</FieldDescription>
      )}
      {fieldErrors.body && <FieldError>{fieldErrors.body}</FieldError>}
    </Field>
  );

  const attachmentsField = (
    <Field>
      {!isGeneral && (
        <FieldLabel htmlFor="post-attachments">
          {type === "matrimonial" ? "Photos" : "Images or PDFs"}
        </FieldLabel>
      )}
      <input
        ref={fileInputRef}
        id="post-attachments"
        type="file"
        multiple
        disabled={uploadingFiles || pending || attachments.length >= 4}
        accept={
          type === "matrimonial"
            ? "image/jpeg,image/png,image/webp"
            : "image/jpeg,image/png,image/webp,application/pdf"
        }
        onChange={handleFilePick}
        className="sr-only"
      />
      <Button
        type="button"
        variant="outline"
        disabled={uploadingFiles || attachments.length >= 4}
        onClick={() => fileInputRef.current?.click()}
        className="min-h-11 w-full sm:w-fit"
      >
        <Paperclip data-icon="inline-start" aria-hidden="true" />
        {uploadingFiles
          ? "Uploading..."
          : type === "matrimonial"
            ? `Add photos${attachments.length > 0 ? ` (${attachments.length}/4)` : ""}`
            : `Add photos or PDFs${attachments.length > 0 ? ` (${attachments.length}/4)` : ""}`}
      </Button>
      <FieldDescription>
        {type === "matrimonial"
          ? "Up to 4 photos · JPEG, PNG or WebP up to 5 MB"
          : "Up to 4 files · JPEG, PNG or WebP up to 5 MB · PDF up to 10 MB"}
      </FieldDescription>

      {attachments.length > 0 && (
        <ul className="flex flex-col gap-2 pt-1">
          {attachments.map((item, idx) => (
            <li
              key={item.receipt}
              className="flex items-center justify-between gap-2 rounded-lg border p-2"
            >
              <button
                type="button"
                disabled={!item.previewUrl}
                onClick={() => {
                  const previewable = attachments.filter((att) =>
                    Boolean(att.previewUrl)
                  );
                  const targetIdx = previewable.findIndex(
                    (att) => att.receipt === item.receipt
                  );
                  if (targetIdx >= 0) setPreviewIndex(targetIdx);
                }}
                aria-label={`Preview ${item.originalName}`}
                className="flex min-h-11 min-w-0 flex-1 items-center gap-2.5 rounded-md px-1 text-left transition-colors hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
              >
                {item.kind === "image" && item.previewUrl ? (
                  <img
                    src={item.previewUrl}
                    alt={item.originalName}
                    className="size-10 shrink-0 rounded object-cover"
                  />
                ) : (
                  <FileText
                    className="size-5 shrink-0 text-primary"
                    aria-hidden="true"
                  />
                )}
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm">
                    {item.originalName}
                  </span>
                  {item.kind === "pdf" && (
                    <span className="block text-xs text-muted-foreground">
                      PDF · {formatMediaBytes(item.byteSize)}
                    </span>
                  )}
                </span>
              </button>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={() => removeAttachment(idx)}
                aria-label={`Remove ${item.originalName}`}
                className="min-h-11 min-w-11 shrink-0"
              >
                <X aria-hidden="true" />
              </Button>
            </li>
          ))}
        </ul>
      )}
    </Field>
  );

  const generalDisableSubmit =
    isGeneral && !body.trim() && attachments.length === 0;

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!pending) {
          setOpen(next);
          if (!next) {
            resetForm();
          }
        }
      }}
    >
      {!isControlled && (
        <DialogTrigger
          render={
            trigger ?? (
              <Button className="min-h-11 w-full sm:w-auto">
                <Plus data-icon="inline-start" aria-hidden="true" />
                Create post
              </Button>
            )
          }
        />
      )}

      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Create post</DialogTitle>
          <DialogDescription>{typeDescriptions[type]}</DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-5">
          {error && (
            <Alert variant="destructive">
              <AlertCircle aria-hidden="true" />
              <AlertTitle>Could not publish</AlertTitle>
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}

          <fieldset disabled={pending} className="contents">
            <FieldGroup>
              <Field>
                <FieldLabel htmlFor="post-type">Post type</FieldLabel>
                <Select
                  value={type}
                  items={postTypeItems}
                  onValueChange={(value) => {
                    if (value) {
                      const nextType = value as PostType;
                      if (nextType === "matrimonial") {
                        const pdfs = attachments.filter(
                          (att) => att.kind === "pdf"
                        );
                        if (pdfs.length > 0) {
                          for (const pdf of pdfs) {
                            revokePreviewUrl(pdf.previewUrl);
                          }
                          setAttachments((prev) =>
                            prev.filter((att) => att.kind !== "pdf")
                          );
                          setPreviewIndex(null);
                          toast.info(
                            "Removed PDF attachments; matrimonial posts accept photos only."
                          );
                        }
                      }
                      setType(nextType);
                      setError(null);
                      setFieldErrors({});
                    }
                  }}
                >
                  <SelectTrigger
                    id="post-type"
                    className="min-h-11 w-full text-base sm:text-sm"
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      <SelectItem value="general">Post (Text / Image)</SelectItem>
                      <SelectItem value="job">Job (Hiring / Seeking)</SelectItem>
                      <SelectItem value="matrimonial">Matrimonial</SelectItem>
                      <SelectItem value="newborn">
                        Newborn Announcement
                      </SelectItem>
                      <SelectItem value="obituary">
                        Obituary Notice
                      </SelectItem>
                      {canPublishOfficial && (
                        <>
                          <SelectItem value="event">Event (Official)</SelectItem>
                          <SelectItem value="news">News (Official)</SelectItem>
                        </>
                      )}
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </Field>

              {isGeneral && (
                <>
                  {messageField}
                  {attachmentsField}
                </>
              )}

              {!isGeneral && (
                <>
                  <FormSection
                    legend="Required"
                    description={
                      needsModeratorApproval
                        ? "Fill these in. Submitted for moderator review before publishing."
                        : "Fill these in to publish."
                    }
                  >
                    {titleField}

                    {type === "job" && (
                      <>
                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                          <Field>
                            <FieldLabel htmlFor="job-intent">Purpose</FieldLabel>
                            <Select
                              value={jobIntent}
                              items={jobIntentItems}
                              onValueChange={(v) => {
                                if (v === "hiring" || v === "seeking") {
                                  setJobIntent(v);
                                }
                              }}
                            >
                              <SelectTrigger
                                id="job-intent"
                                className="min-h-11 w-full text-base sm:text-sm"
                              >
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectGroup>
                                  <SelectItem value="hiring">Hiring</SelectItem>
                                  <SelectItem value="seeking">
                                    Looking for work
                                  </SelectItem>
                                </SelectGroup>
                              </SelectContent>
                            </Select>
                          </Field>

                          <Field>
                            <FieldLabel htmlFor="job-work-mode">
                              Work mode
                            </FieldLabel>
                            <Select
                              value={workMode}
                              items={workModeItems}
                              onValueChange={(v) => {
                                if (
                                  v === "onsite" ||
                                  v === "remote" ||
                                  v === "hybrid"
                                ) {
                                  setWorkMode(v);
                                }
                              }}
                            >
                              <SelectTrigger
                                id="job-work-mode"
                                className="min-h-11 w-full text-base sm:text-sm"
                              >
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectGroup>
                                  <SelectItem value="onsite">On-site</SelectItem>
                                  <SelectItem value="remote">Remote</SelectItem>
                                  <SelectItem value="hybrid">Hybrid</SelectItem>
                                </SelectGroup>
                              </SelectContent>
                            </Select>
                          </Field>
                        </div>

                        <Field>
                          <FieldLabel htmlFor="job-employment-type">
                            Employment type
                          </FieldLabel>
                          <Select
                            value={employmentType}
                            items={employmentTypeItems}
                            onValueChange={(v) => {
                              if (v) {
                                setEmploymentType(
                                  v as
                                    | "full_time"
                                    | "part_time"
                                    | "contract"
                                    | "freelance"
                                    | "internship"
                                );
                              }
                            }}
                          >
                            <SelectTrigger
                              id="job-employment-type"
                              className="min-h-11 w-full text-base sm:text-sm"
                            >
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectGroup>
                                <SelectItem value="full_time">
                                  Full time
                                </SelectItem>
                                <SelectItem value="part_time">
                                  Part time
                                </SelectItem>
                                <SelectItem value="contract">Contract</SelectItem>
                                <SelectItem value="freelance">
                                  Freelance
                                </SelectItem>
                                <SelectItem value="internship">
                                  Internship
                                </SelectItem>
                              </SelectGroup>
                            </SelectContent>
                          </Select>
                        </Field>
                      </>
                    )}

                    {type === "event" && (
                      <Field data-invalid={Boolean(fieldErrors.startsAt)}>
                        <FieldLabel htmlFor="event-starts-at">Starts</FieldLabel>
                        <Input
                          id="event-starts-at"
                          type="datetime-local"
                          value={startsAt}
                          onChange={(e) => setStartsAt(e.target.value)}
                          aria-invalid={Boolean(fieldErrors.startsAt)}
                          className="min-h-11 text-base sm:text-sm"
                          required
                        />
                        {fieldErrors.startsAt && (
                          <FieldError>{fieldErrors.startsAt}</FieldError>
                        )}
                      </Field>
                    )}

                    {type === "matrimonial" && (
                      <>
                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                          <Field>
                            <FieldLabel htmlFor="matrimonial-looking-for">
                              Looking for
                            </FieldLabel>
                            <Select
                              value={lookingFor}
                              items={lookingForItems}
                              onValueChange={(v) => {
                                if (v === "bride" || v === "groom") {
                                  setLookingFor(v);
                                }
                              }}
                            >
                              <SelectTrigger
                                id="matrimonial-looking-for"
                                className="min-h-11 w-full text-base sm:text-sm"
                              >
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectGroup>
                                  <SelectItem value="bride">Bride</SelectItem>
                                  <SelectItem value="groom">Groom</SelectItem>
                                </SelectGroup>
                              </SelectContent>
                            </Select>
                          </Field>

                          <Field>
                            <FieldLabel htmlFor="matrimonial-posted-for">
                              Posted for
                            </FieldLabel>
                            <Select
                              value={postedFor}
                              items={postedForItems}
                              onValueChange={(v) => {
                                if (v) {
                                  setPostedFor(
                                    v as
                                      | "self"
                                      | "son"
                                      | "daughter"
                                      | "sibling"
                                      | "relative"
                                  );
                                }
                              }}
                            >
                              <SelectTrigger
                                id="matrimonial-posted-for"
                                className="min-h-11 w-full text-base sm:text-sm"
                              >
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectGroup>
                                  <SelectItem value="self">Self</SelectItem>
                                  <SelectItem value="son">Son</SelectItem>
                                  <SelectItem value="daughter">
                                    Daughter
                                  </SelectItem>
                                  <SelectItem value="sibling">Sibling</SelectItem>
                                  <SelectItem value="relative">
                                    Relative
                                  </SelectItem>
                                </SelectGroup>
                              </SelectContent>
                            </Select>
                          </Field>
                        </div>

                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                          <Field data-invalid={Boolean(fieldErrors.age)}>
                            <FieldLabel htmlFor="matrimonial-age">Age</FieldLabel>
                            <Input
                              id="matrimonial-age"
                              type="number"
                              min={18}
                              max={100}
                              value={age}
                              onChange={(e) => setAge(e.target.value)}
                              aria-invalid={Boolean(fieldErrors.age)}
                              className="min-h-11 text-base sm:text-sm"
                              required
                            />
                            <FieldDescription>
                              Must be 18 or older.
                            </FieldDescription>
                            {fieldErrors.age && (
                              <FieldError>{fieldErrors.age}</FieldError>
                            )}
                          </Field>

                          <Field>
                            <FieldLabel htmlFor="matrimonial-status">
                              Marital status
                            </FieldLabel>
                            <Select
                              value={maritalStatus}
                              items={maritalStatusItems}
                              onValueChange={(v) => {
                                if (
                                  v === "never_married" ||
                                  v === "divorced" ||
                                  v === "widowed"
                                ) {
                                  setMaritalStatus(v);
                                }
                              }}
                            >
                              <SelectTrigger
                                id="matrimonial-status"
                                className="min-h-11 w-full text-base sm:text-sm"
                              >
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectGroup>
                                  <SelectItem value="never_married">
                                    Never married
                                  </SelectItem>
                                  <SelectItem value="divorced">
                                    Divorced
                                  </SelectItem>
                                  <SelectItem value="widowed">Widowed</SelectItem>
                                </SelectGroup>
                              </SelectContent>
                            </Select>
                          </Field>
                        </div>
                      </>
                    )}

                    {(type === "newborn" || type === "obituary") && (
                      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <Field data-invalid={Boolean(fieldErrors.honoreeName)}>
                          <FieldLabel htmlFor="life-honoree">
                            {type === "newborn" ? "Baby's name" : "Full name"}
                          </FieldLabel>
                          <Input
                            id="life-honoree"
                            value={honoreeName}
                            onChange={(e) => setHonoreeName(e.target.value)}
                            aria-invalid={Boolean(fieldErrors.honoreeName)}
                            className="min-h-11 text-base sm:text-sm"
                            required
                          />
                          {fieldErrors.honoreeName && (
                            <FieldError>{fieldErrors.honoreeName}</FieldError>
                          )}
                        </Field>

                        <Field data-invalid={Boolean(fieldErrors.eventDate)}>
                          <FieldLabel htmlFor="life-date">
                            {type === "newborn"
                              ? "Date of birth"
                              : "Date of passing"}
                          </FieldLabel>
                          <Input
                            id="life-date"
                            type="date"
                            value={eventDate}
                            onChange={(e) => setEventDate(e.target.value)}
                            aria-invalid={Boolean(fieldErrors.eventDate)}
                            className="min-h-11 text-base sm:text-sm"
                            required
                          />
                          {fieldErrors.eventDate && (
                            <FieldError>{fieldErrors.eventDate}</FieldError>
                          )}
                        </Field>
                      </div>
                    )}

                    {messageField}
                  </FormSection>

                  <FieldSeparator />

                  <FormSection
                    legend="Optional"
                    description="Add anything that helps people respond."
                  >
                    {type === "job" && (
                      <>
                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                          <Field
                            data-invalid={Boolean(fieldErrors.companyOrPerson)}
                          >
                            <FieldLabel htmlFor="job-company">
                              Company or your name
                            </FieldLabel>
                            <Input
                              id="job-company"
                              value={companyOrPerson}
                              onChange={(e) =>
                                setCompanyOrPerson(e.target.value)
                              }
                              aria-invalid={Boolean(
                                fieldErrors.companyOrPerson
                              )}
                              className="min-h-11 text-base sm:text-sm"
                            />
                            {fieldErrors.companyOrPerson && (
                              <FieldError>
                                {fieldErrors.companyOrPerson}
                              </FieldError>
                            )}
                          </Field>

                          <Field data-invalid={Boolean(fieldErrors.location)}>
                            <FieldLabel htmlFor="job-location">
                              Location
                            </FieldLabel>
                            <Input
                              id="job-location"
                              value={jobLocation}
                              onChange={(e) => setJobLocation(e.target.value)}
                              aria-invalid={Boolean(fieldErrors.location)}
                              placeholder="City or Remote"
                              className="min-h-11 text-base sm:text-sm"
                            />
                            {fieldErrors.location && (
                              <FieldError>{fieldErrors.location}</FieldError>
                            )}
                          </Field>
                        </div>

                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                          <Field
                            data-invalid={Boolean(fieldErrors.compensation)}
                          >
                            <FieldLabel htmlFor="job-compensation">
                              Pay
                            </FieldLabel>
                            <Input
                              id="job-compensation"
                              value={compensation}
                              onChange={(e) => setCompensation(e.target.value)}
                              aria-invalid={Boolean(fieldErrors.compensation)}
                              placeholder="Salary or pay range"
                              className="min-h-11 text-base sm:text-sm"
                            />
                            {fieldErrors.compensation && (
                              <FieldError>
                                {fieldErrors.compensation}
                              </FieldError>
                            )}
                          </Field>

                          <Field data-invalid={Boolean(fieldErrors.contactNote)}>
                            <FieldLabel htmlFor="job-contact">
                              How to apply
                            </FieldLabel>
                            <Input
                              id="job-contact"
                              value={contactNote}
                              onChange={(e) => setContactNote(e.target.value)}
                              aria-invalid={Boolean(fieldErrors.contactNote)}
                              placeholder="Email, link, or contact note"
                              className="min-h-11 text-base sm:text-sm"
                            />
                            {fieldErrors.contactNote && (
                              <FieldError>{fieldErrors.contactNote}</FieldError>
                            )}
                          </Field>
                        </div>
                      </>
                    )}

                    {type === "event" && (
                      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <Field data-invalid={Boolean(fieldErrors.endsAt)}>
                          <FieldLabel htmlFor="event-ends-at">Ends</FieldLabel>
                          <Input
                            id="event-ends-at"
                            type="datetime-local"
                            value={endsAt}
                            onChange={(e) => setEndsAt(e.target.value)}
                            aria-invalid={Boolean(fieldErrors.endsAt)}
                            className="min-h-11 text-base sm:text-sm"
                          />
                          {fieldErrors.endsAt && (
                            <FieldError>{fieldErrors.endsAt}</FieldError>
                          )}
                        </Field>

                        <Field data-invalid={Boolean(fieldErrors.venue)}>
                          <FieldLabel htmlFor="event-venue">Venue</FieldLabel>
                          <Input
                            id="event-venue"
                            value={venue}
                            onChange={(e) => setVenue(e.target.value)}
                            aria-invalid={Boolean(fieldErrors.venue)}
                            placeholder="Community hall or address"
                            className="min-h-11 text-base sm:text-sm"
                          />
                          {fieldErrors.venue && (
                            <FieldError>{fieldErrors.venue}</FieldError>
                          )}
                        </Field>
                      </div>
                    )}

                    {type === "matrimonial" && (
                      <>
                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                          <Field data-invalid={Boolean(fieldErrors.city)}>
                            <FieldLabel htmlFor="matrimonial-city">
                              City
                            </FieldLabel>
                            <Input
                              id="matrimonial-city"
                              value={city}
                              onChange={(e) => setCity(e.target.value)}
                              aria-invalid={Boolean(fieldErrors.city)}
                              className="min-h-11 text-base sm:text-sm"
                            />
                            {fieldErrors.city && (
                              <FieldError>{fieldErrors.city}</FieldError>
                            )}
                          </Field>

                          <Field data-invalid={Boolean(fieldErrors.education)}>
                            <FieldLabel htmlFor="matrimonial-education">
                              Education
                            </FieldLabel>
                            <Input
                              id="matrimonial-education"
                              value={education}
                              onChange={(e) => setEducation(e.target.value)}
                              aria-invalid={Boolean(fieldErrors.education)}
                              className="min-h-11 text-base sm:text-sm"
                            />
                            {fieldErrors.education && (
                              <FieldError>{fieldErrors.education}</FieldError>
                            )}
                          </Field>

                          <Field data-invalid={Boolean(fieldErrors.occupation)}>
                            <FieldLabel htmlFor="matrimonial-occupation">
                              Occupation
                            </FieldLabel>
                            <Input
                              id="matrimonial-occupation"
                              value={occupation}
                              onChange={(e) => setOccupation(e.target.value)}
                              aria-invalid={Boolean(fieldErrors.occupation)}
                              className="min-h-11 text-base sm:text-sm"
                            />
                            {fieldErrors.occupation && (
                              <FieldError>{fieldErrors.occupation}</FieldError>
                            )}
                          </Field>
                        </div>

                        <Field data-invalid={Boolean(fieldErrors.preferences)}>
                          <FieldLabel htmlFor="matrimonial-preferences">
                            Partner preferences
                          </FieldLabel>
                          <Textarea
                            id="matrimonial-preferences"
                            value={preferences}
                            onChange={(e) => setPreferences(e.target.value)}
                            aria-invalid={Boolean(fieldErrors.preferences)}
                            rows={2}
                            className="text-base sm:text-sm"
                          />
                          {fieldErrors.preferences && (
                            <FieldError>{fieldErrors.preferences}</FieldError>
                          )}
                        </Field>
                      </>
                    )}

                    {(type === "newborn" || type === "obituary") && (
                      <>
                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                          <Field data-invalid={Boolean(fieldErrors.familyName)}>
                            <FieldLabel htmlFor="life-family">
                              {type === "newborn" ? "Parents" : "Family"}
                            </FieldLabel>
                            <Input
                              id="life-family"
                              value={familyName}
                              onChange={(e) => setFamilyName(e.target.value)}
                              aria-invalid={Boolean(fieldErrors.familyName)}
                              className="min-h-11 text-base sm:text-sm"
                            />
                            {fieldErrors.familyName && (
                              <FieldError>{fieldErrors.familyName}</FieldError>
                            )}
                          </Field>

                          <Field data-invalid={Boolean(fieldErrors.location)}>
                            <FieldLabel htmlFor="life-location">
                              Location
                            </FieldLabel>
                            <Input
                              id="life-location"
                              value={lifeLocation}
                              onChange={(e) => setLifeLocation(e.target.value)}
                              aria-invalid={Boolean(fieldErrors.location)}
                              className="min-h-11 text-base sm:text-sm"
                            />
                            {fieldErrors.location && (
                              <FieldError>{fieldErrors.location}</FieldError>
                            )}
                          </Field>
                        </div>

                        {type === "obituary" && (
                          <Field
                            data-invalid={Boolean(fieldErrors.memorialDetails)}
                          >
                            <FieldLabel htmlFor="life-memorial">
                              Funeral or memorial service
                            </FieldLabel>
                            <Textarea
                              id="life-memorial"
                              value={memorialDetails}
                              onChange={(e) =>
                                setMemorialDetails(e.target.value)
                              }
                              aria-invalid={Boolean(fieldErrors.memorialDetails)}
                              rows={2}
                              className="text-base sm:text-sm"
                            />
                            {fieldErrors.memorialDetails && (
                              <FieldError>
                                {fieldErrors.memorialDetails}
                              </FieldError>
                            )}
                          </Field>
                        )}
                      </>
                    )}

                    {attachmentsField}
                  </FormSection>

                  {type === "matrimonial" && (
                    <Field
                      orientation="horizontal"
                      data-invalid={Boolean(fieldErrors.adultConsentConfirmed)}
                      className="rounded-lg border p-3.5"
                    >
                      <Checkbox
                        id="matrimonial-consent"
                        checked={adultConsentConfirmed}
                        onCheckedChange={(checked) =>
                          setAdultConsentConfirmed(Boolean(checked))
                        }
                        aria-invalid={Boolean(
                          fieldErrors.adultConsentConfirmed
                        )}
                      />
                      <FieldContent>
                        <FieldLabel htmlFor="matrimonial-consent">
                          I confirm age and consent
                        </FieldLabel>
                        <FieldDescription>
                          I confirm the person is at least 18 years old and
                          consented to this matrimonial listing.
                        </FieldDescription>
                        {fieldErrors.adultConsentConfirmed && (
                          <FieldError>
                            {fieldErrors.adultConsentConfirmed}
                          </FieldError>
                        )}
                      </FieldContent>
                    </Field>
                  )}
                </>
              )}
            </FieldGroup>
          </fieldset>

          <div className="sticky bottom-0 -mx-4 border-t border-border bg-popover px-4 pt-3 pb-1">
            <Button
              type="submit"
              disabled={pending || uploadingFiles || generalDisableSubmit}
              className="min-h-11 w-full"
            >
              {pending
                ? isGeneral
                  ? "Posting..."
                  : needsModeratorApproval
                    ? "Submitting..."
                    : "Publishing..."
                : isGeneral
                  ? "Post"
                  : needsModeratorApproval
                    ? "Submit for review"
                    : "Publish"}
            </Button>
          </div>
        </form>

        <MediaPreviewDialog
          items={attachments
            .filter((att) => Boolean(att.previewUrl))
            .map(
              (att): MediaPreviewItem => ({
                id: att.receipt,
                kind: att.kind,
                url: att.previewUrl!,
                name: att.originalName,
                byteSize: att.byteSize,
              })
            )}
          index={previewIndex}
          onIndexChange={setPreviewIndex}
        />
      </DialogContent>
    </Dialog>
  );
}
