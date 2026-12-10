"use client";

import { AlertCircle, CheckCircle2, Save } from "lucide-react";
import { useActionState, useEffect, useState } from "react";
import { toast } from "sonner";
import { SignOutButton } from "@/components/sign-out-button";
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
import { type ActionState, updateAccountAction } from "@/modules/auth/actions";

type AccountSettingsProps = {
  initialName: string;
  phoneNumber: string;
  phoneNumberVerified: boolean;
  initialPhoneVisibility: "public" | "private";
  role: string;
};

const initialState: ActionState = {};

export function AccountSettingsForm({
  initialName,
  phoneNumber,
  phoneNumberVerified,
  initialPhoneVisibility,
  role,
}: AccountSettingsProps) {
  const [name, setName] = useState(initialName);
  const [draftPublicPhone, setDraftPublicPhone] = useState<boolean | null>(null);
  const [state, formAction, pending] = useActionState(
    async (prevState: ActionState, formData: FormData) => {
      const submittedVisibility = formData.get("phoneVisibility");
      const submittedDraft =
        formData.get("visibilityChanged") === "true"
          ? submittedVisibility === "public"
          : null;
      const result = await updateAccountAction(prevState, formData);
      if (result.success) {
        setDraftPublicPhone((current) =>
          current === submittedDraft ? null : current
        );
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

  return (
    <Card className="w-full max-w-lg">
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle className="text-xl">Account settings</CardTitle>
          <Badge variant="secondary">{role}</Badge>
        </div>
        <CardDescription>
          Manage your profile name and phone number privacy.
        </CardDescription>
      </CardHeader>

      <CardContent className="flex flex-col gap-6">
        <div className="flex flex-col gap-2 rounded-lg border bg-muted/40 p-3.5">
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
                <FieldError id="account-name-error">{state.fieldErrors.name}</FieldError>
              )}
            </Field>

            <Field orientation="horizontal" className="rounded-lg border p-3.5">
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
                onCheckedChange={setDraftPublicPhone}
                disabled={pending}
              />
            </Field>
          </FieldGroup>

          <Button type="submit" disabled={pending} className="min-h-11 w-full">
            <Save data-icon="inline-start" />
            {pending ? "Saving..." : "Save changes"}
          </Button>
        </form>
      </CardContent>

      <Separator />

      <CardFooter className="pt-4">
        <SignOutButton variant="outline" fullWidth />
      </CardFooter>
    </Card>
  );
}
