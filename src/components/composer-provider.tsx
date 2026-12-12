"use client";

import { createContext, useCallback, useContext, useMemo, useState } from "react";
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
  initialType: "general",
});

export function ComposerProvider({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const [initialType, setInitialType] = useState<PostType>("general");

  const openComposer = useCallback((type?: PostType) => {
    setInitialType(type ?? "general");
    setOpen(true);
  }, []);

  const contextValue = useMemo(() => ({ openComposer }), [openComposer]);
  const internalValue = useMemo(
    () => ({ open, setOpen, initialType }),
    [open, initialType]
  );

  return (
    <ComposerContext.Provider value={contextValue}>
      <ComposerInternalContext.Provider value={internalValue}>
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
