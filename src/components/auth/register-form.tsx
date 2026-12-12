"use client";

import { useQueryClient } from "@tanstack/react-query";
import { AlertCircle, Eye, EyeOff, UserPlus } from "lucide-react";
import Link from "next/link";
import { useActionState, useEffect, useState } from "react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import {
  type ActionState,
  registerWithPhoneAction,
} from "@/modules/auth/actions";

const initialState: ActionState = {};

export function RegisterForm({ nextPath = null }: { nextPath?: string | null }) {
  const queryClient = useQueryClient();
  const [state, formAction, pending] = useActionState(
    registerWithPhoneAction,
    initialState
  );
  const [name, setName] = useState("");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isPublicPhone, setIsPublicPhone] = useState(false);

  useEffect(() => {
    if (state.redirectTo) {
      queryClient.clear();
      window.location.replace(state.redirectTo);
    }
  }, [state.redirectTo, queryClient]);

  return (
    <div className="flex w-full flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Create account</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          One phone number per account. You control whether others can see it.
        </p>
      </div>

      <form action={formAction} noValidate className="flex flex-col gap-5">
          {state.error && (
            <Alert variant="destructive">
              <AlertCircle />
              <AlertTitle>Registration failed</AlertTitle>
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
            name="next"
            value={nextPath ?? ""}
          />
          <FieldGroup>
            <Field data-invalid={Boolean(state.fieldErrors?.name)}>
              <FieldLabel htmlFor="register-name">Full name</FieldLabel>
              <Input
                id="register-name"
                name="name"
                type="text"
                autoComplete="name"
                placeholder="Aarav Patel"
                value={name}
                onChange={(e) => setName(e.target.value)}
                aria-invalid={Boolean(state.fieldErrors?.name)}
                aria-describedby={
                  state.fieldErrors?.name ? "register-name-error" : undefined
                }
                className="min-h-11 text-base sm:text-sm"
                required
              />
              {state.fieldErrors?.name && (
                <FieldError id="register-name-error">
                  {state.fieldErrors.name}
                </FieldError>
              )}
            </Field>

            <Field data-invalid={Boolean(state.fieldErrors?.phoneNumber)}>
              <FieldLabel htmlFor="register-phone">Phone number</FieldLabel>
              <Input
                id="register-phone"
                name="phoneNumber"
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                placeholder="+14155550100"
                value={phoneNumber}
                onChange={(e) => setPhoneNumber(e.target.value)}
                aria-invalid={Boolean(state.fieldErrors?.phoneNumber)}
                aria-describedby={
                  state.fieldErrors?.phoneNumber ? "register-phone-error" : undefined
                }
                className="min-h-11 text-base sm:text-sm"
                required
              />
              <FieldDescription>
                Required with country code. Strictly 1 phone = 1 account.
              </FieldDescription>
              {state.fieldErrors?.phoneNumber && (
                <FieldError id="register-phone-error">
                  {state.fieldErrors.phoneNumber}
                </FieldError>
              )}
            </Field>

            <Field data-invalid={Boolean(state.fieldErrors?.password)}>
              <FieldLabel htmlFor="register-password">Password</FieldLabel>
              <div className="relative">
                <Input
                  id="register-password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  aria-invalid={Boolean(state.fieldErrors?.password)}
                  aria-describedby={
                    state.fieldErrors?.password ? "register-password-error" : undefined
                  }
                  className="min-h-11 pr-11 text-base sm:text-sm"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className="absolute right-0 top-0 inline-flex size-11 items-center justify-center rounded-r-md text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                </button>
              </div>
              <FieldDescription>Minimum 8 characters.</FieldDescription>
              {state.fieldErrors?.password && (
                <FieldError id="register-password-error">
                  {state.fieldErrors.password}
                </FieldError>
              )}
            </Field>

            <Field orientation="horizontal" className="pt-1">
              <FieldContent>
                <FieldLabel htmlFor="register-phone-visibility">
                  Make phone number public
                </FieldLabel>
                <FieldDescription>
                  {isPublicPhone
                    ? "Public: all community members can see your phone number."
                    : "Private: only connected family members and admins can see it."}
                </FieldDescription>
              </FieldContent>
              <Switch
                id="register-phone-visibility"
                checked={isPublicPhone}
                onCheckedChange={setIsPublicPhone}
              />
            </Field>
          </FieldGroup>

        <Button type="submit" disabled={pending} className="min-h-11 w-full">
          <UserPlus data-icon="inline-start" />
          {pending ? "Creating account..." : "Create account"}
        </Button>
      </form>

      <div className="border-t pt-4 text-center">
        <p className="text-sm text-muted-foreground">
          Already have an account?{" "}
          <Link
            href={
              nextPath
                ? `/login?next=${encodeURIComponent(nextPath)}`
                : "/login"
            }
            className="inline-flex min-h-11 items-center px-1 font-medium text-foreground underline underline-offset-4 hover:text-primary"
          >
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
}
