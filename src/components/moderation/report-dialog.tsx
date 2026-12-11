"use client";

import { Flag } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { createReportAction } from "@/modules/moderation/actions";

const reasonItems: Record<string, string> = {
  spam: "Spam or unwanted promotion",
  harassment: "Harassment or bullying",
  misinformation: "False or misleading info",
  inappropriate: "Inappropriate content",
  scam: "Scam or fraud",
  other: "Other",
};

export function ReportDialog({
  targetType,
  targetId,
  targetLabel,
  iconOnly = false,
}: {
  targetType: "post" | "comment" | "user" | "message";
  targetId: string;
  targetLabel?: string;
  iconOnly?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<
    "spam" | "harassment" | "misinformation" | "inappropriate" | "scam" | "other"
  >("spam");
  const [details, setDetails] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      const result = await createReportAction({
        targetType,
        targetId,
        reason,
        details,
      });

      if (!result.ok) {
        setError(result.error);
        return;
      }

      toast.success("Report submitted for moderator review.");
      setDetails("");
      setReason("spam");
      setOpen(false);
    } catch {
      setError("Could not submit report right now.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!submitting) {
          setOpen(nextOpen);
        }
      }}
    >
      <DialogTrigger
        render={
          iconOnly ? (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label={`Report ${targetType}`}
              className="min-h-11 min-w-11 text-muted-foreground hover:text-destructive"
            >
              <Flag className="size-4" />
            </Button>
          ) : (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="min-h-11 gap-1.5 text-muted-foreground hover:text-destructive"
            >
              <Flag className="size-4" />
              <span>Report{targetLabel ? ` ${targetLabel}` : ""}</span>
            </Button>
          )
        }
      />

      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Report {targetType}</DialogTitle>
          <DialogDescription>
            Tell moderators why this {targetType} should be reviewed.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <Field>
            <FieldLabel htmlFor={`report-reason-${targetId}`}>Reason</FieldLabel>
            <Select
              value={reason}
              items={reasonItems}
              disabled={submitting}
              onValueChange={(value) => {
                if (value) {
                  setReason(
                    value as
                      | "spam"
                      | "harassment"
                      | "misinformation"
                      | "inappropriate"
                      | "scam"
                      | "other"
                  );
                }
              }}
            >
              <SelectTrigger
                id={`report-reason-${targetId}`}
                className="min-h-11 w-full text-base sm:text-sm"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectGroup>
                  {Object.entries(reasonItems).map(([value, label]) => (
                    <SelectItem key={value} value={value}>
                      {label}
                    </SelectItem>
                  ))}
                </SelectGroup>
              </SelectContent>
            </Select>
          </Field>

          <Field>
            <FieldLabel htmlFor={`report-details-${targetId}`}>
              Additional details (optional)
            </FieldLabel>
            <Textarea
              id={`report-details-${targetId}`}
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              rows={3}
              maxLength={1000}
              disabled={submitting}
              placeholder="Provide any helpful context for moderators..."
              className="text-base sm:text-sm"
            />
          </Field>

          {error && <FieldError>{error}</FieldError>}

          <DialogFooter className="gap-2 sm:gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={submitting}
              onClick={() => setOpen(false)}
              className="min-h-11"
            >
              Cancel
            </Button>
            <Button type="submit" disabled={submitting} className="min-h-11">
              {submitting ? "Submitting..." : "Submit report"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
