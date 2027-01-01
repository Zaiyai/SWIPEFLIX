const TMDB_BASE_URL = "https://api.themoviedb.org/3";
const TMDB_IMAGE_BASE = "https://image.tmdb.org/t/p";

export interface MovieCastMember {
  name: string;
  init: string;
}

export interface MovieCard {
  id: number;
  title: string;
  year: string;
  runtime: string;
  rating: string;
  votesCount: string;
  cert: string;
  genres: string[];
  director: string;
  synopsis: string;
  cast: MovieCastMember[];
  poster: string;
  bgImg: string;
  popularity: number;
}

interface TmdbTrendingItem {
  id: number;
  title?: string;
  original_title?: string;
  overview?: string;
  poster_path?: string | null;
  backdrop_path?: string | null;
  release_date?: string;
  vote_average?: number;
  vote_count?: number;
  popularity?: number;
  adult?: boolean;
}

interface TmdbTrendingResponse {
  results?: TmdbTrendingItem[];
}

interface TmdbMovieDetailResponse {
  id: number;
  title?: string;
  overview?: string;
  poster_path?: string | null;
  backdrop_path?: string | null;
  release_date?: string;
  runtime?: number | null;
  vote_average?: number;
  vote_count?: number;
  popularity?: number;
  genres?: { id: number; name: string }[];
  credits?: {
    cast?: { name: string; order?: number }[];
    crew?: { name: string; job?: string }[];
  };
  release_dates?: {
    results?: {
      iso_3166_1: string;
      release_dates: { certification?: string }[];
    }[];
  };
}

function getTmdbHeaders(): HeadersInit {
  const token = process.env.TMDB_READ_ACCESS_TOKEN;
  if (!token) {
    throw new Error("Missing TMDB_READ_ACCESS_TOKEN environment variable");
  }
  return {
    Authorization: `Bearer ${token}`,
    accept: "application/json",
  };
}

function formatRuntime(minutes?: number | null): string {
  if (!minutes || minutes <= 0) return "—";
  const hrs = Math.floor(minutes / 60);
  const mins = minutes % 60;
  if (hrs === 0) return `${mins}m`;
  return mins > 0 ? `${hrs}h ${mins}m` : `${hrs}h`;
}

function formatVotesCount(count?: number): string {
  if (!count || count <= 0) return "New on TMDB";
  if (count >= 1000) {
    return `${(count / 1000).toFixed(1)}k TMDB votes`;
  }
  return `${count} TMDB votes`;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function extractUsCertification(
  releaseDates?: TmdbMovieDetailResponse["release_dates"]
): string {
  const us = releaseDates?.results?.find((r) => r.iso_3166_1 === "US");
  const cert = us?.release_dates?.find(
    (d) => d.certification && d.certification.trim().length > 0
  )?.certification;
  return cert?.trim() || "NR";
}

async function tmdbFetch<T>(path: string): Promise<T> {
  const response = await fetch(`${TMDB_BASE_URL}${path}`, {
    headers: getTmdbHeaders(),
    cache: "no-store",
  });

  if (!response.ok) {
    throw new Error(`TMDB request failed (${response.status}): ${path}`);
  }

  return response.json() as Promise<T>;
}

export async function getTopRatedMovies(page = 1) {
  return tmdbFetch(`/movie/top_rated?page=${page}`);
}

/**
 * Fetches trending movies from TMDB (movie-only endpoint) and enriches each
 * with runtime, director, cast, genres, and US certification.
 */
export async function getTrendingMoviesDeck(
  limit: number
): Promise<MovieCard[]> {
  const clampedLimit = Math.max(10, Math.min(30, limit));
  const pagesToFetch = clampedLimit > 20 ? [1, 2] : [1];

  const trendingPages = await Promise.all(
    pagesToFetch.map((page) =>
      tmdbFetch<TmdbTrendingResponse>(
        `/trending/movie/week?language=en-US&page=${page}`
      )
    )
  );

  const seen = new Set<number>();
  const candidates: TmdbTrendingItem[] = [];

  for (const pageData of trendingPages) {
    for (const item of pageData.results ?? []) {
      if (!item.id || seen.has(item.id)) continue;
      if (item.adult) continue;
      if (!item.poster_path) continue;
      seen.add(item.id);
      candidates.push(item);
      if (candidates.length >= clampedLimit) break;
    }
    if (candidates.length >= clampedLimit) break;
  }

  if (candidates.length === 0) {
    throw new Error("No trending movies returned from TMDB");
  }

  const enriched = await Promise.all(
    candidates.map(async (item): Promise<MovieCard> => {
      const fallbackYear = item.release_date
        ? item.release_date.slice(0, 4)
        : "—";
      const posterPath = item.poster_path!;
      const backdropPath = item.backdrop_path || posterPath;

      try {
        const detail = await tmdbFetch<TmdbMovieDetailResponse>(
          `/movie/${item.id}?language=en-US&append_to_response=credits,release_dates`
        );

        const director =
          detail.credits?.crew?.find((c) => c.job === "Director")?.name || "—";

        const cast: MovieCastMember[] = (detail.credits?.cast ?? [])
          .slice(0, 4)
          .map((actor) => ({
            name: actor.name,
            init: getInitials(actor.name),
          }));

        const genres = (detail.genres ?? [])
          .slice(0, 3)
          .map((g) => g.name)
          .filter(Boolean);

        const year = detail.release_date
          ? detail.release_date.slice(0, 4)
          : fallbackYear;

        return {
          id: detail.id,
          title: detail.title || item.title || item.original_title || "Untitled",
          year,
          runtime: formatRuntime(detail.runtime),
          rating: (detail.vote_average ?? item.vote_average ?? 0).toFixed(1),
          votesCount: formatVotesCount(detail.vote_count ?? item.vote_count),
          cert: extractUsCertification(detail.release_dates),
          genres: genres.length > 0 ? genres : ["Trending"],
          director,
          synopsis:
            detail.overview ||
            item.overview ||
            "No synopsis available for this title.",
          cast,
          poster: `${TMDB_IMAGE_BASE}/w780${detail.poster_path || posterPath}`,
          bgImg: `${TMDB_IMAGE_BASE}/w1280${detail.backdrop_path || backdropPath}`,
          popularity: detail.popularity ?? item.popularity ?? 0,
        };
      } catch {
        return {
          id: item.id,
          title: item.title || item.original_title || "Untitled",
          year: fallbackYear,
          runtime: "—",
          rating: (item.vote_average ?? 0).toFixed(1),
          votesCount: formatVotesCount(item.vote_count),
          cert: "NR",
          genres: ["Trending"],
          director: "—",
          synopsis: item.overview || "No synopsis available for this title.",
          cast: [],
          poster: `${TMDB_IMAGE_BASE}/w780${posterPath}`,
          bgImg: `${TMDB_IMAGE_BASE}/w1280${backdropPath}`,
          popularity: item.popularity ?? 0,
        };
      }
    })
  );

  return enriched;
}
