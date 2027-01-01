import { describe, expect, it } from "vitest";
import {
  IDLE_DROP_SECONDS,
  MAX_PLAYERS,
  generateRoomCode,
  normalizeRoomCode,
  sanitizeNickname,
  shuffleArray,
} from "@/lib/rooms";

describe("room utilities", () => {
  it("normalizes room codes to trimmed uppercase max 12 chars", () => {
    expect(normalizeRoomCode("  flix-8429  ")).toBe("FLIX-8429");
    expect(normalizeRoomCode("abcdefghijklmno")).toBe("ABCDEFGHIJKL");
  });

  it("generates FLIX-XXXX codes in range 1000-9999", () => {
    for (let i = 0; i < 20; i++) {
      const code = generateRoomCode();
      expect(code).toMatch(/^FLIX-\d{4}$/);
    }
  });

  it("sanitizes nicknames with 12-char limit and Guest fallback", () => {
    expect(sanitizeNickname("  Alex  ")).toBe("Alex");
    expect(sanitizeNickname("")).toBe("Guest");
    expect(sanitizeNickname(null)).toBe("Guest");
    expect(sanitizeNickname("VeryLongNickname")).toBe("VeryLongNick");
  });

  it("shuffles arrays without mutating input or dropping elements", () => {
    const input = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
    const snapshot = [...input];
    const shuffled = shuffleArray(input);
    expect(input).toEqual(snapshot);
    expect(shuffled).toHaveLength(input.length);
    expect([...shuffled].sort((a, b) => a - b)).toEqual(input);
  });

  it("enforces expected room constants", () => {
    expect(MAX_PLAYERS).toBe(8);
    expect(IDLE_DROP_SECONDS).toBe(60);
  });
});
