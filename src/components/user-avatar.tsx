"use client";

import { User } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  getAvatarInitials,
  getAvatarToneClass,
  parseAvatarUrl,
} from "@/lib/avatar-utils";
import { cn } from "@/lib/utils";

type UserAvatarSize = "xs" | "sm" | "md" | "lg" | "xl";

const sizeClasses: Record<UserAvatarSize, string> = {
  xs: "size-6 text-[10px]",
  sm: "size-8 text-xs",
  md: "size-10 text-sm",
  lg: "size-14 text-base",
  xl: "size-20 text-xl",
};

export function UserAvatar({
  userId,
  name,
  image,
  size = "md",
  decorative = true,
  isPlaceholder = false,
  className,
}: {
  userId?: string | null;
  name: string;
  image?: string | null;
  size?: UserAvatarSize;
  decorative?: boolean;
  isPlaceholder?: boolean;
  className?: string;
}) {
  const toneClass = isPlaceholder
    ? "bg-muted text-muted-foreground"
    : getAvatarToneClass(userId || name);
  const initials = getAvatarInitials(name);
  const parsedImage = parseAvatarUrl(image);
  const safeImage =
    parsedImage && (!userId || parsedImage.userId === userId) ? image : null;

  return (
    <Avatar
      className={cn(
        sizeClasses[size],
        isPlaceholder
          ? "border border-dashed border-border"
          : "ring-1 ring-border/60",
        className
      )}
    >
      {safeImage && !isPlaceholder && (
        <AvatarImage
          src={safeImage}
          alt={decorative ? "" : name}
          loading="lazy"
          decoding="async"
        />
      )}
      <AvatarFallback className={cn(toneClass, "font-semibold tracking-tight")}>
        {isPlaceholder ? (
          <User className="size-1/2 opacity-70" aria-hidden="true" />
        ) : (
          initials
        )}
      </AvatarFallback>
    </Avatar>
  );
}
