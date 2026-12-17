"use client";

import {
  AlertCircle,
  Camera,
  ChevronRight,
  Loader2,
  Save,
  ShieldCheck,
  Trash2,
  Users,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useActionState, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { SignOutButton } from "@/components/sign-out-button";
import { ThemeToggle } from "@/components/theme-toggle";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldError,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { UserAvatar } from "@/components/user-avatar";
import { formatRoleLabel } from "@/lib/post-theme";
import { isModeratorOrAdmin } from "@/lib/permissions";
import {
  type ActionState,
  removeAvatarAction,
  updateAccountAction,
  updateAvatarAction,
} from "@/modules/auth/actions";

type AccountSettingsProps = {
  userId: string;
  initialName: string;
  initialImage: string | null;
  phoneNumber: string;
  phoneNumberVerified: boolean;
  initialPhoneVisibility: "public" | "private";
  role: string;
  contactsCount?: number;
  pendingContactsCount?: number;
};

const initialState: ActionState = {};

export function AccountSettingsForm({
  userId,
  initialName,
  initialImage,
  phoneNumber,
  phoneNumberVerified,
  initialPhoneVisibility,
  role,
  contactsCount = 0,
  pendingContactsCount = 0,
}: AccountSettingsProps) {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [name, setName] = useState(initialName);
  const [savedName, setSavedName] = useState(initialName);
  const [avatarOverride, setAvatarOverride] = useState<string | null | undefined>(
    undefined
  );
  const avatarUrl =
    avatarOverride !== undefined ? avatarOverride : initialImage;
  const [avatarBusy, setAvatarBusy] = useState(false);
  const [confirmRemoveAvatar, setConfirmRemoveAvatar] = useState(false);
  const [draftPublicPhone, setDraftPublicPhone] = useState<boolean | null>(null);
  const [state, formAction, pending] = useActionState(
    async (prevState: ActionState, formData: FormData) => {
      const submittedName = String(formData.get("name") ?? "").trim();
      const submittedPublic = formData.get("phoneVisibility") === "public";
      const result = await updateAccountAction(prevState, formData);
      if (result.success) {
        if (submittedName) setSavedName(submittedName);
        setDraftPublicPhone((current) =>
          current === submittedPublic ? null : current
        );
        router.refresh();
      }
      return result;
    },
    initialState
  );
  const savedPublicPhone = state.savedPhoneVisibility
    ? state.savedPhoneVisibility === "public"
    : initialPhoneVisibility === "public";
  const isPublicPhone = draftPublicPhone ?? savedPublicPhone;
  const visibilityChanged =
    draftPublicPhone !== null && draftPublicPhone !== savedPublicPhone;
  const nameChanged = name.trim() !== savedName.trim();
  const isDirty = nameChanged || visibilityChanged;

  useEffect(() => {
    if (state.success && state.savedAt) {
      toast.success(state.success);
    }
  }, [state.success, state.savedAt]);

  async function handleAvatarFileChange(
    event: React.ChangeEvent<HTMLInputElement>
  ) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    setAvatarBusy(true);
    try {
      const uploadBody = new FormData();
      uploadBody.set("scope", "avatar");
      uploadBody.set("file", file);

      const uploadRes = await fetch("/api/media/upload", {
        method: "POST",
        body: uploadBody,
      });
      const uploadData = (await uploadRes.json().catch(() => ({}))) as {
        receipt?: string;
        error?: string;
      };

      if (!uploadRes.ok || !uploadData.receipt) {
        toast.error(uploadData.error ?? "Failed to upload profile photo.");
        return;
      }

      const result = await updateAvatarAction(uploadData.receipt);
      if (result.error || !result.image) {
        toast.error(result.error ?? "Could not save profile photo.");
        return;
      }

      setAvatarOverride(result.image);
      setConfirmRemoveAvatar(false);
      toast.success("Profile photo updated.");
      router.refresh();
    } catch {
      toast.error("Could not upload profile photo. Please try again.");
    } finally {
      setAvatarBusy(false);
    }
  }

  async function handleRemoveAvatar() {
    setAvatarBusy(true);
    try {
      const result = await removeAvatarAction();
      if (result.error) {
        toast.error(result.error);
        return;
      }
      setAvatarOverride(null);
      setConfirmRemoveAvatar(false);
      toast.success("Profile photo removed.");
      router.refresh();
    } catch {
      toast.error("Could not remove profile photo.");
    } finally {
      setAvatarBusy(false);
    }
  }

  return (
    <div className="flex w-full flex-col gap-4 sm:gap-5">
      <Card className="gap-0 overflow-hidden py-0">
        <CardContent className="flex flex-col gap-3 p-4 sm:p-5">
          <div className="flex items-center gap-3.5">
            <UserAvatar
              userId={userId}
              name={name || initialName}
              image={avatarUrl}
              size="lg"
            />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="truncate font-heading text-base font-semibold text-foreground sm:text-lg">
                  {name || initialName}
                </span>
                <Badge variant="secondary" className="text-[11px] font-medium">
                  {formatRoleLabel(role)}
                </Badge>
              </div>
              <p className="mt-0.5 truncate text-xs text-muted-foreground sm:text-sm">
                {phoneNumber} · {phoneNumberVerified ? "Verified" : "Unverified"}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 border-t border-border/60 pt-3">
            <input
              ref={fileInputRef}
              type="file"
              tabIndex={-1}
              accept="image/jpeg,image/png,image/webp"
              onChange={(e) => void handleAvatarFileChange(e)}
              className="sr-only"
              aria-label="Upload profile photo"
            />
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={avatarBusy}
              onClick={() => fileInputRef.current?.click()}
              className="min-h-11 gap-1.5"
            >
              {avatarBusy ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <Camera className="size-4" />
              )}
              <span>{avatarUrl ? "Change photo" : "Add photo"}</span>
            </Button>

            {avatarUrl && (
              <>
                {confirmRemoveAvatar ? (
                  <>
                    <Button
                      type="button"
                      size="sm"
                      variant="destructive"
                      disabled={avatarBusy}
                      onClick={() => void handleRemoveAvatar()}
                      className="min-h-11"
                    >
                      Confirm remove
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      disabled={avatarBusy}
                      onClick={() => setConfirmRemoveAvatar(false)}
                      className="min-h-11"
                    >
                      Cancel
                    </Button>
                  </>
                ) : (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    disabled={avatarBusy}
                    onClick={() => setConfirmRemoveAvatar(true)}
                    className="min-h-11 gap-1.5 text-destructive hover:text-destructive"
                  >
                    <Trash2 className="size-4" />
                    <span>Remove</span>
                  </Button>
                )}
              </>
            )}
          </div>
        </CardContent>
      </Card>

      <form action={formAction} noValidate className="flex flex-col gap-4">
        {state.error && (
          <Alert variant="destructive">
            <AlertCircle />
            <AlertTitle>Update failed</AlertTitle>
            <AlertDescription>{state.error}</AlertDescription>
          </Alert>
        )}

        <input
          type="hidden"
          name="phoneVisibility"
          value={isPublicPhone ? "public" : "private"}
        />
        <input
          type="hidden"
          name="visibilityChanged"
          value={visibilityChanged ? "true" : "false"}
        />

        <Card className="py-0">
          <CardContent className="divide-y divide-border/60 px-0">
            <div className="p-4 sm:p-5">
              <Field data-invalid={Boolean(state.fieldErrors?.name)}>
                <FieldLabel htmlFor="account-name">Display name</FieldLabel>
                <Input
                  id="account-name"
                  name="name"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  aria-invalid={Boolean(state.fieldErrors?.name)}
                  aria-describedby={
                    state.fieldErrors?.name ? "account-name-error" : undefined
                  }
                  className="min-h-11 text-base sm:text-sm"
                  required
                />
                {state.fieldErrors?.name && (
                  <FieldError id="account-name-error">
                    {state.fieldErrors.name}
                  </FieldError>
                )}
              </Field>
            </div>

            <div className="p-4 sm:p-5">
              <Field orientation="horizontal">
                <FieldContent>
                  <FieldLabel htmlFor="account-phone-visibility">
                    Public phone number
                  </FieldLabel>
                  <FieldDescription>
                    {isPublicPhone
                      ? "Visible to all community members."
                      : "Visible only to your trusted contacts and admins."}
                  </FieldDescription>
                </FieldContent>
                <Switch
                  id="account-phone-visibility"
                  checked={isPublicPhone}
                  disabled={pending}
                  onCheckedChange={(checked) => setDraftPublicPhone(checked)}
                />
              </Field>
            </div>

            <div className="flex flex-col gap-3 p-4 sm:p-5">
              <span className="text-sm font-medium">Theme</span>
              <ThemeToggle variant="segmented" />
            </div>

            <Link
              href={
                pendingContactsCount > 0
                  ? "/contacts?tab=requests"
                  : "/contacts"
              }
              className="flex min-h-14 items-center justify-between gap-3 p-4 transition-colors hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:p-5"
            >
              <div className="flex min-w-0 items-center gap-3">
                <Users
                  className="size-5 shrink-0 text-primary"
                  aria-hidden="true"
                />
                <div className="flex min-w-0 flex-col gap-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-medium">
                      Trusted contacts
                    </span>
                    {pendingContactsCount > 0 ? (
                      <Badge className="px-1.5 py-0 text-[11px] tabular-nums">
                        {pendingContactsCount} pending
                      </Badge>
                    ) : contactsCount > 0 ? (
                      <Badge
                        variant="secondary"
                        className="px-1.5 py-0 text-[11px] tabular-nums"
                      >
                        {contactsCount}
                      </Badge>
                    ) : null}
                  </div>
                  <span className="text-xs text-muted-foreground">
                    Optional contacts who can see your private phone and message
                    you directly.
                  </span>
                </div>
              </div>
              <ChevronRight
                className="size-4 shrink-0 text-muted-foreground"
                aria-hidden="true"
              />
            </Link>

            {isModeratorOrAdmin(role) && (
              <Link
                href="/moderation"
                className="flex min-h-14 items-center justify-between gap-3 p-4 transition-colors hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:p-5"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <ShieldCheck
                    className="size-5 shrink-0 text-primary"
                    aria-hidden="true"
                  />
                  <div className="flex min-w-0 flex-col gap-0.5">
                    <span className="text-sm font-medium">
                      Moderation queue
                    </span>
                    <span className="text-xs text-muted-foreground">
                      Review pending posts, reports, and members.
                    </span>
                  </div>
                </div>
                <ChevronRight
                  className="size-4 shrink-0 text-muted-foreground"
                  aria-hidden="true"
                />
              </Link>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 p-4 sm:p-5">
              <div className="flex flex-col gap-0.5">
                <span className="text-sm font-medium">Sign out</span>
                <span className="text-xs text-muted-foreground">
                  End your session on this browser.
                </span>
              </div>
              <SignOutButton />
            </div>
          </CardContent>
        </Card>

        {isDirty && (
          <div className="flex justify-end">
            <Button type="submit" disabled={pending} className="min-h-11 w-full sm:w-fit">
              <Save data-icon="inline-start" />
              {pending ? "Saving..." : "Save changes"}
            </Button>
          </div>
        )}
      </form>
    </div>
  );
}
