"use client";

import {
  AlertCircle,
  Camera,
  Loader2,
  Save,
  Trash2,
} from "lucide-react";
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
    <div className="flex w-full flex-col gap-6">
      <Card>
        <CardContent className="flex flex-col items-center gap-4 pt-6 text-center sm:flex-row sm:items-center sm:justify-between sm:text-left">
          <div className="flex flex-col items-center gap-4 sm:flex-row">
            <div className="relative">
              <UserAvatar
                userId={userId}
                name={name || initialName}
                image={avatarUrl}
                size="xl"
              />
              <input
                ref={fileInputRef}
                type="file"
                tabIndex={-1}
                accept="image/jpeg,image/png,image/webp"
                onChange={(e) => void handleAvatarFileChange(e)}
                className="sr-only"
                aria-label="Upload profile photo"
              />
              <button
                type="button"
                disabled={avatarBusy}
                onClick={() => fileInputRef.current?.click()}
                aria-label={avatarUrl ? "Change profile photo" : "Upload profile photo"}
                className="absolute -bottom-1 -right-1 inline-flex size-9 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-sm ring-4 ring-card transition-colors hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                {avatarBusy ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <Camera className="size-4" />
                )}
              </button>
            </div>

            <div className="flex flex-col gap-1">
              <div className="flex flex-wrap items-center justify-center gap-2 sm:justify-start">
                <span className="font-heading text-lg font-semibold">
                  {name || initialName}
                </span>
                <Badge variant="secondary">{formatRoleLabel(role)}</Badge>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2 text-xs text-muted-foreground sm:justify-start">
                <span className="font-mono">{phoneNumber}</span>
                <Badge variant={phoneNumberVerified ? "outline" : "secondary"}>
                  {phoneNumberVerified ? "Verified" : "Unverified (v1)"}
                </Badge>
              </div>
            </div>
          </div>

          {avatarUrl && (
            <div className="flex items-center gap-2">
              {confirmRemoveAvatar ? (
                <>
                  <Button
                    type="button"
                    size="sm"
                    variant="destructive"
                    disabled={avatarBusy}
                    onClick={() => void handleRemoveAvatar()}
                  >
                    Confirm remove
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    disabled={avatarBusy}
                    onClick={() => setConfirmRemoveAvatar(false)}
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
                  className="gap-1.5 text-destructive hover:text-destructive"
                >
                  <Trash2 className="size-4" />
                  <span>Remove photo</span>
                </Button>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      <form action={formAction} noValidate className="flex flex-col gap-5">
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

        <div className="flex flex-col gap-2">
          <p className="px-1 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Profile &amp; Privacy
          </p>
          <Card className="py-0">
            <CardContent className="divide-y divide-border/60 px-0">
              <div className="p-5">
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

              <div className="p-5">
                <Field orientation="horizontal">
                  <FieldContent>
                    <FieldLabel htmlFor="account-phone-visibility">
                      Public phone number
                    </FieldLabel>
                    <FieldDescription>
                      {isPublicPhone
                        ? "Visible to all community members."
                        : "Private: visible only to connected family members and admins."}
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
            </CardContent>
          </Card>
        </div>

        {isDirty && (
          <div className="flex justify-end">
            <Button type="submit" disabled={pending} className="min-h-11 w-full sm:w-fit">
              <Save data-icon="inline-start" />
              {pending ? "Saving..." : "Save changes"}
            </Button>
          </div>
        )}
      </form>

      <div className="flex flex-col gap-2">
        <p className="px-1 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          Appearance
        </p>
        <Card className="py-0">
          <CardContent className="flex flex-col gap-3 p-5">
            <div className="flex flex-col gap-0.5">
              <span className="text-sm font-medium">Theme</span>
              <p className="text-xs text-muted-foreground">
                Choose how Community X looks on this device.
              </p>
            </div>
            <ThemeToggle variant="segmented" />
          </CardContent>
        </Card>
      </div>

      <div className="flex flex-col gap-2">
        <p className="px-1 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          Session
        </p>
        <Card className="py-0">
          <CardContent className="flex flex-wrap items-center justify-between gap-3 p-5">
            <div className="flex flex-col gap-0.5">
              <span className="text-sm font-medium">Signed in on this device</span>
              <span className="text-xs text-muted-foreground">
                End your current session on this browser.
              </span>
            </div>
            <SignOutButton />
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
