"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { requireUserId } from "@/lib/auth/session";
import { setCoachMessageRejected } from "@/server/coach-history";
import type { ActionResult } from "./diary";

const rejectSchema = z.object({ id: z.uuid(), rejected: z.boolean() });

export async function markCoachMessageBoring(input: z.input<typeof rejectSchema>): Promise<ActionResult> {
  try {
    const userId = await requireUserId();
    const { id, rejected } = rejectSchema.parse(input);
    await setCoachMessageRejected(userId, id, rejected);
    refresh();
    return { ok: true, data: undefined };
  } catch (error) {
    if (error instanceof z.ZodError) return { ok: false, error: "Messaggio non valido." };
    return { ok: false, error: error instanceof Error ? error.message : "Qualcosa non ha funzionato. Riprova." };
  }
}
