"use client";

import { useQueryClient } from "@tanstack/react-query";
import { LogOut } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { authClient } from "@/lib/auth-client";

export function SignOutButton({
  variant = "ghost",
  fullWidth = false,
}: {
  variant?: "ghost" | "outline" | "destructive";
  fullWidth?: boolean;
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [pending, setPending] = useState(false);

  async function handleSignOut() {
    setPending(true);
    try {
      const result = await authClient.signOut();
      if (result?.error) {
        toast.error(result.error.message ?? "Could not sign out. Please try again.");
        setPending(false);
        return;
      }
      queryClient.clear();
      toast.success("Signed out.");
      router.push("/login");
      router.refresh();
    } catch {
      toast.error("Could not sign out. Please try again.");
      setPending(false);
    }
  }

  return (
    <Button
      type="button"
      variant={variant}
      disabled={pending}
      onClick={handleSignOut}
      className={fullWidth ? "min-h-11 w-full" : "min-h-11"}
    >
      <LogOut data-icon="inline-start" />
      {pending ? "Signing out..." : "Sign out"}
    </Button>
  );
}
