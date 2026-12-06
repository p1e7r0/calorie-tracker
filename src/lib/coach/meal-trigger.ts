export const mealQuietSeconds = 25;
export const mealNotificationSpacingMilliseconds = 15 * 60_000;
export const staleClaimMilliseconds = 10 * 60_000;

const mealSlotPrefix = "meal-";

export function mealSlot(meal: string) {
  return `${mealSlotPrefix}${meal}`;
}

export function mealIsSettled({
  mealEntryCount,
  secondsSinceLastEntry,
}: {
  mealEntryCount: number;
  secondsSinceLastEntry: number | null;
}) {
  if (mealEntryCount === 0 || secondsSinceLastEntry === null) return false;
  return secondsSinceLastEntry >= mealQuietSeconds;
}

type Claim = { slot: string | null; level: string; text: string | null; sent: boolean; createdAt: Date };

export function isStaleClaim(claim: Omit<Claim, "slot">, now: Date) {
  return (
    claim.text === null &&
    !claim.sent &&
    claim.level !== "silence" &&
    now.getTime() - claim.createdAt.getTime() >= staleClaimMilliseconds
  );
}

export function followsAnotherMealNotification(
  slot: string,
  messages: readonly Pick<Claim, "slot" | "createdAt">[],
  now: Date,
) {
  return messages.some(
    (message) =>
      message.slot !== null &&
      message.slot !== slot &&
      message.slot.startsWith(mealSlotPrefix) &&
      now.getTime() - message.createdAt.getTime() < mealNotificationSpacingMilliseconds,
  );
}
