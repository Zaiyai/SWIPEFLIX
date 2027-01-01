import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getTrendingMoviesDeck } from "@/lib/tmdb";

function makeTrendingItem(id: number, overrides: Record<string, unknown> = {}) {
  return {
    id,
    title: `Movie ${id}`,
    overview: `Overview for ${id}`,
    poster_path: `/poster-${id}.jpg`,
    backdrop_path: `/backdrop-${id}.jpg`,
    release_date: "2025-05-01",
    vote_average: 7.5,
    vote_count: 1500,
    popularity: 100 + id,
    adult: false,
    ...overrides,
  };
}

describe("TMDB trending deck service", () => {
  const originalToken = process.env.TMDB_READ_ACCESS_TOKEN;

  beforeEach(() => {
    process.env.TMDB_READ_ACCESS_TOKEN = "test-token";
  });

  afterEach(() => {
    process.env.TMDB_READ_ACCESS_TOKEN = originalToken;
    vi.restoreAllMocks();
  });

  it("throws when TMDB_READ_ACCESS_TOKEN is missing (no mock fallback)", async () => {
    delete process.env.TMDB_READ_ACCESS_TOKEN;
    await expect(getTrendingMoviesDeck(10)).rejects.toThrow(
      "Missing TMDB_READ_ACCESS_TOKEN"
    );
  });

  it("throws when TMDB returns 401 Unauthorized (no mock fallback)", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response("Unauthorized", { status: 401 })
    );

    await expect(getTrendingMoviesDeck(10)).rejects.toThrow(
      "TMDB request failed (401)"
    );
  });

  it("clamps deck size to [10, 30], filters adult/missing posters, and deduplicates", async () => {
    const page1 = [
      makeTrendingItem(1, { adult: true }), // filtered
      makeTrendingItem(2, { poster_path: null }), // filtered
      ...Array.from({ length: 20 }, (_, i) => makeTrendingItem(100 + i)),
    ];
    const page2 = [
      makeTrendingItem(100), // duplicate of page 1
      ...Array.from({ length: 15 }, (_, i) => makeTrendingItem(200 + i)),
    ];

    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockImplementation(async (input) => {
        const url = String(input);
        if (url.includes("/trending/movie/week") && url.includes("page=1")) {
          return new Response(JSON.stringify({ results: page1 }), {
            status: 200,
          });
        }
        if (url.includes("/trending/movie/week") && url.includes("page=2")) {
          return new Response(JSON.stringify({ results: page2 }), {
            status: 200,
          });
        }
        const match = url.match(/\/movie\/(\d+)\?/);
        const id = match ? Number(match[1]) : 999;
        return new Response(
          JSON.stringify({
            id,
            title: `Enriched ${id}`,
            overview: `Synopsis ${id}`,
            poster_path: `/poster-${id}.jpg`,
            backdrop_path: `/backdrop-${id}.jpg`,
            release_date: "2025-06-15",
            runtime: 125,
            vote_average: 8.2,
            vote_count: 2400,
            popularity: 250,
            genres: [{ id: 1, name: "Action" }],
            credits: {
              crew: [{ name: "Jane Director", job: "Director" }],
              cast: [{ name: "Lead Actor" }],
            },
            release_dates: {
              results: [
                {
                  iso_3166_1: "US",
                  release_dates: [{ certification: "PG-13" }],
                },
              ],
            },
          }),
          { status: 200 }
        );
      });

    const deck = await getTrendingMoviesDeck(50); // clamped to 30
    expect(deck).toHaveLength(30);
    expect(new Set(deck.map((m) => m.id)).size).toBe(30);
    expect(deck[0].director).toBe("Jane Director");
    expect(deck[0].cert).toBe("PG-13");
    expect(deck[0].runtime).toBe("2h 5m");
    expect(fetchMock).toHaveBeenCalled();
  });

  it("falls back to real trending item fields if a single detail request fails", async () => {
    const page1 = Array.from({ length: 10 }, (_, i) =>
      makeTrendingItem(500 + i)
    );

    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes("/trending/movie/week")) {
        return new Response(JSON.stringify({ results: page1 }), {
          status: 200,
        });
      }
      return new Response("Not Found", { status: 404 });
    });

    const deck = await getTrendingMoviesDeck(5); // clamped to 10
    expect(deck).toHaveLength(10);
    expect(deck[0].title).toBe("Movie 500");
    expect(deck[0].cert).toBe("NR");
    expect(deck[0].director).toBe("—");
  });
});
