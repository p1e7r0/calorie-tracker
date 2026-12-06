"use client";

import { ThumbsDownIcon } from "lucide-react";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { markCoachMessageBoring } from "@/app/actions/coach";
import { Button } from "@/components/ui/button";

export function BoringButton({ messageId, initialRejected }: { messageId: string; initialRejected: boolean }) {
  const [rejected, setRejected] = useState(initialRejected);
  const [isPending, startTransition] = useTransition();

  function toggle() {
    const next = !rejected;
    setRejected(next);
    startTransition(async () => {
      const result = await markCoachMessageBoring({ id: messageId, rejected: next });
      if (!result.ok) {
        setRejected(!next);
        toast.error(result.error);
      }
    });
  }

  return (
    <Button
      variant={rejected ? "secondary" : "ghost"}
      size="sm"
      disabled={isPending}
      aria-pressed={rejected}
      onClick={toggle}
    >
      <ThumbsDownIcon />
      {rejected ? "Segnata come noiosa" : "Noiosa"}
    </Button>
  );
}
