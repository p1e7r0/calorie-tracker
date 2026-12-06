import type { Metadata } from "next";
import { Suspense } from "react";
import { BackHeader } from "@/components/app-shell/back-header";
import { ScreenBody } from "@/components/app-shell/screen";
import { BoringButton } from "@/components/coach/boring-button";
import { Skeleton } from "@/components/ui/skeleton";
import { getCurrentUser } from "@/lib/auth/session";
import { coachTitles } from "@/lib/coach/text";
import { currentTime, formatDayLabel, todayIsoDate } from "@/lib/nutrition/days";
import { listCoachMessages } from "@/server/coach-history";

export const metadata: Metadata = { title: "Messaggi del coach" };

export default function CoachHistoryPage() {
  return (
    <>
      <BackHeader title="Messaggi del coach" backHref="/profile" />
      <Suspense
        fallback={
          <ScreenBody>
            <div className="flex flex-col gap-3">
              <Skeleton className="h-20 w-full" />
              <Skeleton className="h-20 w-full" />
              <Skeleton className="h-20 w-full" />
            </div>
          </ScreenBody>
        }
      >
        <CoachHistory />
      </Suspense>
    </>
  );
}

async function CoachHistory() {
  const user = await getCurrentUser();
  const messages = await listCoachMessages(user.id);
  const today = todayIsoDate();
  const days = [...new Set(messages.map((message) => message.day))];
  return (
    <ScreenBody>
      {messages.length === 0 ? (
        <p className="py-12 text-center text-sm text-muted-foreground">
          Ancora nessun messaggio: il coach si fa sentire dopo i pasti, la sera e quando ti pesi.
        </p>
      ) : (
        <div className="flex flex-col gap-6 pb-4">
          {days.map((day) => (
            <section key={day} className="flex flex-col gap-2">
              <h2 className="text-sm font-medium text-muted-foreground">{formatDayLabel(day, today)}</h2>
              <ul className="flex flex-col gap-2">
                {messages
                  .filter((message) => message.day === day)
                  .map((message) => (
                    <li key={message.id} className="rounded-xl border bg-card p-3">
                      <p className="mb-1 flex justify-between gap-2 text-xs text-muted-foreground">
                        <span>{coachTitles[message.kind]}</span>
                        <span>{currentTime(message.createdAt)}</span>
                      </p>
                      <p className="text-sm whitespace-pre-line">{message.text}</p>
                      <div className="mt-2 flex justify-end">
                        <BoringButton messageId={message.id} initialRejected={message.rejectedAt !== null} />
                      </div>
                    </li>
                  ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </ScreenBody>
  );
}
