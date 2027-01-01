export const MAX_PLAYERS = 8;
export const IDLE_DROP_SECONDS = 60;

export function normalizeRoomCode(raw: string): string {
  return raw.trim().toUpperCase().slice(0, 12);
}

export function generateRoomCode(): string {
  const num = Math.floor(1000 + Math.random() * 9000);
  return `FLIX-${num}`;
}

export function sanitizeNickname(raw?: string | null): string {
  const cleaned = (raw ?? "").trim().slice(0, 12);
  return cleaned || "Guest";
}

export function shuffleArray<T>(items: readonly T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}
