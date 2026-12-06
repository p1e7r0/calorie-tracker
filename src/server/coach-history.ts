import "server-only";
import { and, desc, eq, gte, isNotNull } from "drizzle-orm";
import { database } from "@/db";
import { coachMessage } from "@/db/schema";
import { rejectionDays } from "@/lib/coach/variety";

export async function listCoachMessages(userId: string, limit = 60) {
  return database
    .select({
      id: coachMessage.id,
      kind: coachMessage.kind,
      day: coachMessage.day,
      slot: coachMessage.slot,
      level: coachMessage.level,
      text: coachMessage.text,
      rejectedAt: coachMessage.rejectedAt,
      createdAt: coachMessage.createdAt,
    })
    .from(coachMessage)
    .where(and(eq(coachMessage.userId, userId), eq(coachMessage.sent, true)))
    .orderBy(desc(coachMessage.createdAt))
    .limit(limit);
}

export async function setCoachMessageRejected(userId: string, id: string, rejected: boolean) {
  const [updated] = await database
    .update(coachMessage)
    .set({ rejectedAt: rejected ? new Date() : null })
    .where(and(eq(coachMessage.id, id), eq(coachMessage.userId, userId)))
    .returning({ id: coachMessage.id });
  if (!updated) throw new Error("Messaggio non trovato.");
}

export async function listRejectedCoachTexts(userId: string, now = new Date(), limit = 8) {
  const since = new Date(now.getTime() - rejectionDays * 86_400_000);
  const rows = await database
    .select({ text: coachMessage.text })
    .from(coachMessage)
    .where(
      and(
        eq(coachMessage.userId, userId),
        isNotNull(coachMessage.rejectedAt),
        gte(coachMessage.rejectedAt, since),
        isNotNull(coachMessage.text),
      ),
    )
    .orderBy(desc(coachMessage.rejectedAt))
    .limit(limit);
  return rows.map((row) => row.text ?? "");
}
