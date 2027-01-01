import { cookies } from "next/headers";

export const PLAYER_COOKIE_NAME = "swipeflix_pid";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/**
 * Reads the guest player UUID from the HttpOnly cookie, or returns null.
 */
export async function getPlayerIdFromCookie(): Promise<string | null> {
  const store = await cookies();
  const value = store.get(PLAYER_COOKIE_NAME)?.value;
  if (value && UUID_REGEX.test(value)) {
    return value;
  }
  return null;
}

/**
 * Returns the existing guest player UUID or creates a new one and sets it on the response cookie store.
 */
export async function getOrCreatePlayerId(): Promise<string> {
  const existing = await getPlayerIdFromCookie();
  if (existing) return existing;

  const newId = crypto.randomUUID();
  const store = await cookies();
  store.set(PLAYER_COOKIE_NAME, newId, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 7, // 7 days
  });
  return newId;
}
