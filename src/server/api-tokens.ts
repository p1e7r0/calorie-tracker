import "server-only";
import { and, eq } from "drizzle-orm";
import { database } from "@/db";
import { apiToken } from "@/db/schema";
import { type ApiTokenScope, generateApiToken, hashApiToken, parseBearerToken } from "@/lib/api-token";

function ownedBy(userId: string, scope: ApiTokenScope) {
  return and(eq(apiToken.userId, userId), eq(apiToken.scope, scope));
}

export async function createApiToken(userId: string, scope: ApiTokenScope) {
  const token = generateApiToken();
  await database.transaction(async (transaction) => {
    await transaction.delete(apiToken).where(ownedBy(userId, scope));
    await transaction.insert(apiToken).values({ userId, scope, tokenHash: hashApiToken(token) });
  });
  return token;
}

export async function deleteApiTokens(userId: string, scope?: ApiTokenScope) {
  await database.delete(apiToken).where(scope ? ownedBy(userId, scope) : eq(apiToken.userId, userId));
}

export async function getApiTokenInfo(userId: string, scope: ApiTokenScope) {
  const [row] = await database
    .select({ createdAt: apiToken.createdAt, lastUsedAt: apiToken.lastUsedAt })
    .from(apiToken)
    .where(ownedBy(userId, scope));
  return row ?? null;
}

export async function authenticateApiToken(authorization: string | null, scope: ApiTokenScope) {
  const token = parseBearerToken(authorization);
  if (!token) return null;
  const [row] = await database
    .update(apiToken)
    .set({ lastUsedAt: new Date() })
    .where(and(eq(apiToken.tokenHash, hashApiToken(token)), eq(apiToken.scope, scope)))
    .returning({ userId: apiToken.userId });
  return row?.userId ?? null;
}
