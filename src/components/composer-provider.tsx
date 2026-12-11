"use client";

import { createContext, useCallback, useContext, useState } from "react";
import { PostComposerDialog } from "@/components/feed/post-composer-dialog";
import type { PostType } from "@/modules/feed/schemas";

type ComposerContextValue = {
  openComposer: (type?: PostType) => void;
};

type ComposerInternalState = {
  open: boolean;
  setOpen: (open: boolean) => void;
  initialType: PostType;
};

const ComposerContext = createContext<ComposerContextValue>({
  openComposer: () => {},
});

const ComposerInternalContext = createContext<ComposerInternalState>({
  open: false,
  setOpen: () => {},
  initialType: "job",
});

export function ComposerProvider({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const [initialType, setInitialType] = useState<PostType>("job");

  const openComposer = useCallback((type?: PostType) => {
    setInitialType(type ?? "job");
    setOpen(true);
  }, []);

  return (
    <ComposerContext.Provider value={{ openComposer }}>
      <ComposerInternalContext.Provider value={{ open, setOpen, initialType }}>
        {children}
      </ComposerInternalContext.Provider>
    </ComposerContext.Provider>
  );
}

export function ComposerDialogHost({
  canPublishOfficial,
}: {
  canPublishOfficial: boolean;
}) {
  const { open, setOpen, initialType } = useContext(ComposerInternalContext);

  return (
    <PostComposerDialog
      canPublishOfficial={canPublishOfficial}
      open={open}
      onOpenChange={setOpen}
      initialType={initialType}
    />
  );
}

export function useComposer() {
  return useContext(ComposerContext);
}
