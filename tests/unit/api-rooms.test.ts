import { beforeEach, describe, expect, it, vi } from "vitest";

const { mockQuery, mockRelease, mockGetPlayerIdFromCookie, mockGetOrCreatePlayerId } =
  vi.hoisted(() => ({
    mockQuery: vi.fn(),
    mockRelease: vi.fn(),
    mockGetPlayerIdFromCookie: vi.fn(),
    mockGetOrCreatePlayerId: vi.fn(),
  }));

vi.mock("@/lib/db", () => ({
  ensureSchema: vi.fn().mockResolvedValue(undefined),
  getPool: () => ({
    query: mockQuery,
    connect: vi.fn().mockResolvedValue({
      query: mockQuery,
      release: mockRelease,
    }),
  }),
}));

vi.mock("@/lib/session", () => ({
  getPlayerIdFromCookie: mockGetPlayerIdFromCookie,
  getOrCreatePlayerId: mockGetOrCreatePlayerId,
}));

import { POST as joinRoom } from "@/app/api/rooms/[code]/join/route";
import { PATCH as updateRules } from "@/app/api/rooms/[code]/rules/route";
import { POST as submitSwipe } from "@/app/api/rooms/[code]/swipe/route";

describe("room API limits & match detection", () => {
  beforeEach(() => {
    mockQuery.mockReset();
    mockRelease.mockReset();
    mockGetPlayerIdFromCookie.mockResolvedValue("11111111-1111-4111-8111-111111111111");
    mockGetOrCreatePlayerId.mockResolvedValue("22222222-2222-4222-8222-222222222222");
  });

  it("rejects joining a room that is already full (8 players)", async () => {
    mockQuery
      .mockResolvedValueOnce({}) // BEGIN
      .mockResolvedValueOnce({
        rowCount: 1,
        rows: [
          {
            id: "room-1",
            code: "FLIX-1234",
            status: "lobby",
            deck_size: 20,
            end_mode: "first-match",
            host_player_id: "host-id",
          },
        ],
      })
      .mockResolvedValueOnce({ rowCount: 0, rows: [] }) // existingPlayer
      .mockResolvedValueOnce({ rowCount: 1, rows: [{ cnt: "8" }] }) // activeCount
      .mockResolvedValueOnce({}); // ROLLBACK

    const req = new Request("http://localhost/api/rooms/FLIX-1234/join", {
      method: "POST",
      body: JSON.stringify({ nickname: "Player9" }),
    });
    const res = await joinRoom(req, {
      params: Promise.resolve({ code: "FLIX-1234" }),
    });

    expect(res.status).toBe(409);
    const body = await res.json();
    expect(body.error).toContain("full");
    expect(mockRelease).toHaveBeenCalled();
  });

  it("rejects joining a room after the game has started", async () => {
    mockQuery
      .mockResolvedValueOnce({}) // BEGIN
      .mockResolvedValueOnce({
        rowCount: 1,
        rows: [
          {
            id: "room-1",
            code: "FLIX-1234",
            status: "playing",
            deck_size: 20,
            end_mode: "first-match",
            host_player_id: "host-id",
          },
        ],
      })
      .mockResolvedValueOnce({ rowCount: 0, rows: [] }) // existingPlayer
      .mockResolvedValueOnce({}); // ROLLBACK

    const req = new Request("http://localhost/api/rooms/FLIX-1234/join", {
      method: "POST",
      body: JSON.stringify({ nickname: "LatePlayer" }),
    });
    const res = await joinRoom(req, {
      params: Promise.resolve({ code: "FLIX-1234" }),
    });

    expect(res.status).toBe(409);
    const body = await res.json();
    expect(body.error).toContain("already started");
  });

  it("blocks non-host players from updating room rules", async () => {
    mockQuery.mockResolvedValueOnce({ rowCount: 0, rows: [] });

    const req = new Request("http://localhost/api/rooms/FLIX-1234/rules", {
      method: "PATCH",
      body: JSON.stringify({ deckSize: 15, endMode: "all-deck" }),
    });
    const res = await updateRules(req, {
      params: Promise.resolve({ code: "FLIX-1234" }),
    });

    expect(res.status).toBe(403);
  });

  it("finishes immediately in first-match mode on unanimous watch swipe", async () => {
    mockQuery
      .mockResolvedValueOnce({}) // BEGIN
      .mockResolvedValueOnce({
        rowCount: 1,
        rows: [
          {
            id: "room-1",
            status: "playing",
            end_mode: "first-match",
            winner_movie_id: null,
          },
        ],
      }) // SELECT rooms FOR UPDATE
      .mockResolvedValueOnce({}) // UPDATE players last_seen_at
      .mockResolvedValueOnce({}) // INSERT INTO swipes
      .mockResolvedValueOnce({
        rowCount: 2,
        rows: [
          { id: "11111111-1111-4111-8111-111111111111" },
          { id: "22222222-2222-4222-8222-222222222222" },
        ],
      }) // active players
      .mockResolvedValueOnce({ rowCount: 1, rows: [{ cnt: "2" }] }) // watchCount == activeCount
      .mockResolvedValueOnce({}) // UPDATE rooms finished
      .mockResolvedValueOnce({ rowCount: 1, rows: [{ cnt: "1" }] }) // mySwipes
      .mockResolvedValueOnce({}); // COMMIT

    const req = new Request("http://localhost/api/rooms/FLIX-1234/swipe", {
      method: "POST",
      body: JSON.stringify({ movieId: 550, direction: "watch" }),
    });
    const res = await submitSwipe(req, {
      params: Promise.resolve({ code: "FLIX-1234" }),
    });

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.status).toBe("finished");
    expect(body.winnerMovieId).toBe(550);
  });
});
