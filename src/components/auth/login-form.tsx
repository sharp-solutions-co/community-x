"use client";

import { useQueryClient } from "@tanstack/react-query";
import { AlertCircle, Eye, EyeOff, LogIn } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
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
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { authClient } from "@/lib/auth-client";
import { getSafeReturnPath } from "@/lib/url";
import { loginSchema } from "@/modules/auth/schemas";

export function LoginForm({ nextPath = null }: { nextPath?: string | null }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [phoneNumber, setPhoneNumber] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);
    setFieldErrors({});

    const parsed = loginSchema.safeParse({ phoneNumber, password });
    if (!parsed.success) {
      const nextErrors: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? "form");
        if (!nextErrors[key]) {
          nextErrors[key] = issue.message;
        }
      }
      setFieldErrors(nextErrors);
      return;
    }

    setPending(true);
    try {
      const result = await authClient.signIn.phoneNumber({
        phoneNumber: parsed.data.phoneNumber,
        password: parsed.data.password,
      });

      if (result.error) {
        setFormError(result.error.message ?? "Invalid phone number or password.");
        setPending(false);
        return;
      }

      queryClient.clear();
      toast.success("Welcome back.");
      router.push(getSafeReturnPath(nextPath) ?? "/account");
      router.refresh();
    } catch {
      setFormError("Unable to sign in right now. Please try again.");
      setPending(false);
    }
  }

  return (
    <Card className="w-full max-w-md">
      <CardHeader>
        <CardTitle className="text-xl">Sign in</CardTitle>
        <CardDescription>
          Enter your registered phone number and password.
        </CardDescription>
      </CardHeader>

      <CardContent>
        <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-5">
          {formError && (
            <Alert variant="destructive">
              <AlertCircle />
              <AlertTitle>Sign in failed</AlertTitle>
              <AlertDescription>{formError}</AlertDescription>
            </Alert>
          )}

          <FieldGroup>
            <Field data-invalid={Boolean(fieldErrors.phoneNumber)}>
              <FieldLabel htmlFor="login-phone">Phone number</FieldLabel>
              <Input
                id="login-phone"
                name="phoneNumber"
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                placeholder="+14155550100"
                value={phoneNumber}
                onChange={(e) => {
                  setPhoneNumber(e.target.value);
                  if (fieldErrors.phoneNumber) {
                    setFieldErrors((prev) => ({ ...prev, phoneNumber: "" }));
                  }
                  if (formError) {
                    setFormError(null);
                  }
                }}
                aria-invalid={Boolean(fieldErrors.phoneNumber)}
                aria-describedby={
                  fieldErrors.phoneNumber ? "login-phone-error" : undefined
                }
                className="min-h-11 text-base sm:text-sm"
                required
              />
              <FieldDescription>
                Include country code (e.g. +14155550100).
              </FieldDescription>
              {fieldErrors.phoneNumber && (
                <FieldError id="login-phone-error">
                  {fieldErrors.phoneNumber}
                </FieldError>
              )}
            </Field>

            <Field data-invalid={Boolean(fieldErrors.password)}>
              <FieldLabel htmlFor="login-password">Password</FieldLabel>
              <div className="relative">
                <Input
                  id="login-password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (fieldErrors.password) {
                      setFieldErrors((prev) => ({ ...prev, password: "" }));
                    }
                    if (formError) {
                      setFormError(null);
                    }
                  }}
                  aria-invalid={Boolean(fieldErrors.password)}
                  aria-describedby={
                    fieldErrors.password ? "login-password-error" : undefined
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
              {fieldErrors.password && (
                <FieldError id="login-password-error">
                  {fieldErrors.password}
                </FieldError>
              )}
            </Field>
          </FieldGroup>

          <Button type="submit" disabled={pending} className="min-h-11 w-full">
            <LogIn data-icon="inline-start" />
            {pending ? "Signing in..." : "Sign in"}
          </Button>
        </form>
      </CardContent>

      <CardFooter className="justify-center border-t pt-4">
        <p className="text-sm text-muted-foreground">
          New to Community X?{" "}
          <Link
            href={
              nextPath
                ? `/register?next=${encodeURIComponent(nextPath)}`
                : "/register"
            }
            className="inline-flex min-h-11 items-center px-1 font-medium text-foreground underline underline-offset-4 hover:text-primary"
          >
            Create an account
          </Link>
        </p>
      </CardFooter>
    </Card>
  );
}
