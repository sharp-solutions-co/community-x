"use client";

import {
  AlertCircle,
  Camera,
  CheckCircle2,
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
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Separator } from "@/components/ui/separator";
import { Switch } from "@/components/ui/switch";
import { UserAvatar } from "@/components/user-avatar";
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
  const [avatarOverride, setAvatarOverride] = useState<string | null | undefined>(
    undefined
  );
  const avatarUrl =
    avatarOverride !== undefined ? avatarOverride : initialImage;
  const [avatarBusy, setAvatarBusy] = useState(false);
  const [draftPublicPhone, setDraftPublicPhone] = useState<boolean | null>(null);
  const [state, formAction, pending] = useActionState(
    async (prevState: ActionState, formData: FormData) => {
      const submittedPublic = formData.get("phoneVisibility") === "public";
      const result = await updateAccountAction(prevState, formData);
      if (result.success) {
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
      toast.success("Profile photo removed.");
      router.refresh();
    } catch {
      toast.error("Could not remove profile photo.");
    } finally {
      setAvatarBusy(false);
    }
  }

  return (
    <div className="flex w-full max-w-2xl flex-col gap-5">
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle className="text-xl">Profile & Identity</CardTitle>
            <Badge variant="secondary">{role}</Badge>
          </div>
          <CardDescription>
            Your photo and display name appear on posts, comments, messages, and your family tree.
          </CardDescription>
        </CardHeader>

        <CardContent className="flex flex-col gap-6">
          <div className="flex flex-col gap-4 rounded-xl border bg-muted/30 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-4">
              <UserAvatar
                userId={userId}
                name={name || initialName}
                image={avatarUrl}
                size="xl"
              />
              <div className="flex flex-col gap-1">
                <span className="text-sm font-semibold">Profile photo</span>
                <p className="text-xs text-muted-foreground">
                  JPEG, PNG, or WebP up to 5 MB. Cropped to square automatically.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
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
                <span>{avatarUrl ? "Change photo" : "Upload photo"}</span>
              </Button>
              {avatarUrl && (
                <Button
                  type="button"
                  variant="ghost"
                  disabled={avatarBusy}
                  onClick={() => void handleRemoveAvatar()}
                  className="min-h-11 gap-1.5 text-destructive hover:text-destructive"
                >
                  <Trash2 className="size-4" />
                  <span>Remove</span>
                </Button>
              )}
            </div>
          </div>

          <div className="flex flex-col gap-2 rounded-xl border bg-muted/30 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm font-medium">Registered phone</span>
              <Badge variant={phoneNumberVerified ? "default" : "outline"}>
                {phoneNumberVerified ? "Verified" : "Unverified (v1)"}
              </Badge>
            </div>
            <p className="font-mono text-sm">{phoneNumber}</p>
          </div>

          <form action={formAction} noValidate className="flex flex-col gap-5">
            {state.error && (
              <Alert variant="destructive">
                <AlertCircle />
                <AlertTitle>Update failed</AlertTitle>
                <AlertDescription>{state.error}</AlertDescription>
              </Alert>
            )}

            {state.success && (
              <Alert>
                <CheckCircle2 />
                <AlertTitle>Saved</AlertTitle>
                <AlertDescription>{state.success}</AlertDescription>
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

            <FieldGroup>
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

              <Field orientation="horizontal" className="rounded-xl border p-4">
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
            </FieldGroup>

            <Button type="submit" disabled={pending} className="min-h-11 w-full sm:w-fit">
              <Save data-icon="inline-start" />
              {pending ? "Saving..." : "Save changes"}
            </Button>
          </form>

          <Separator />

          <div className="flex flex-col gap-3">
            <div className="flex flex-col gap-1">
              <span className="text-sm font-medium">Appearance</span>
              <p className="text-xs text-muted-foreground">
                Choose how Community X looks on this device.
              </p>
            </div>
            <ThemeToggle variant="segmented" />
          </div>
        </CardContent>

        <CardFooter className="flex items-center justify-between border-t pt-4">
          <span className="text-xs text-muted-foreground">
            Signed in on this device
          </span>
          <SignOutButton />
        </CardFooter>
      </Card>
    </div>
  );
}
