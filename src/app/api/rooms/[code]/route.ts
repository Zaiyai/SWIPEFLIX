import { NextResponse } from "next/server";
import { ensureSchema, getPool } from "@/lib/db";
import { IDLE_DROP_SECONDS, normalizeRoomCode } from "@/lib/rooms";
import { getPlayerIdFromCookie } from "@/lib/session";

export async function GET(
  _request: Request,
  context: { params: Promise<{ code: string }> }
) {
  try {
    await ensureSchema();
    const { code: rawCode } = await context.params;
    const code = normalizeRoomCode(rawCode);
    const playerId = await getPlayerIdFromCookie();

    const pool = getPool();
    const roomRes = await pool.query<{
      id: string;
      code: string;
      host_player_id: string;
      deck_size: number;
      end_mode: "first-match" | "all-deck";
      status: "lobby" | "playing" | "finished";
      winner_movie_id: number | null;
    }>(
      `SELECT id, code, host_player_id, deck_size, end_mode, status, winner_movie_id
       FROM rooms
       WHERE code = $1`,
      [code]
    );

    if (roomRes.rowCount === 0) {
      return NextResponse.json({ error: "Room not found" }, { status: 404 });
    }

    const room = roomRes.rows[0];

    // Touch current player's heartbeat if they belong to this room
    if (playerId) {
      await pool.query(
        `UPDATE players
         SET last_seen_at = now(), is_active = true
         WHERE room_id = $1 AND id = $2`,
        [room.id, playerId]
      );
    }

    // Drop players who have been idle longer than the grace period (keep at least 1 active player)
    await pool.query(
      `UPDATE players p
       SET is_active = false
       WHERE p.room_id = $1
         AND p.is_active = true
         AND p.last_seen_at < now() - ($2::text || ' seconds')::interval
         AND (
           SELECT COUNT(*) FROM players p2
           WHERE p2.room_id = $1 AND p2.is_active = true
         ) > 1`,
      [room.id, String(IDLE_DROP_SECONDS)]
    );

    const playersRes = await pool.query<{
      id: string;
      nickname: string;
      is_host: boolean;
      is_active: boolean;
    }>(
      `SELECT id, nickname, is_host, is_active
       FROM players
       WHERE room_id = $1 AND is_active = true
       ORDER BY joined_at ASC`,
      [room.id]
    );

    const currentPlayer = playerId
      ? playersRes.rows.find((p) => p.id === playerId) ?? null
      : null;

    let deck: Array<{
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
      cast: { name: string; init: string }[];
      poster: string;
      bgImg: string;
    }> = [];
    let swipedMovieIds: number[] = [];

    if (room.status !== "lobby" && playerId) {
      const deckRes = await pool.query<{
        tmdb_id: number;
        title: string;
        year: string;
        runtime: string;
        rating: string;
        votes_count: string;
        cert: string;
        genres: string[];
        director: string;
        synopsis: string;
        cast_members: { name: string; init: string }[];
        poster: string;
        bg_img: string;
      }>(
        `SELECT rm.tmdb_id, rm.title, rm.year, rm.runtime, rm.rating,
                rm.votes_count, rm.cert, rm.genres, rm.director,
                rm.synopsis, rm.cast_members, rm.poster, rm.bg_img
         FROM player_decks pd
         JOIN room_movies rm
           ON rm.room_id = pd.room_id AND rm.tmdb_id = pd.tmdb_id
         WHERE pd.room_id = $1 AND pd.player_id = $2
         ORDER BY pd.card_order ASC`,
        [room.id, playerId]
      );

      // Fallback to canonical room_movies order if player deck wasn't pre-built
      if (deckRes.rowCount === 0) {
        const fallbackRes = await pool.query<{
          tmdb_id: number;
          title: string;
          year: string;
          runtime: string;
          rating: string;
          votes_count: string;
          cert: string;
          genres: string[];
          director: string;
          synopsis: string;
          cast_members: { name: string; init: string }[];
          poster: string;
          bg_img: string;
        }>(
          `SELECT tmdb_id, title, year, runtime, rating, votes_count, cert,
                  genres, director, synopsis, cast_members, poster, bg_img
           FROM room_movies
           WHERE room_id = $1
           ORDER BY position ASC`,
          [room.id]
        );
        deck = fallbackRes.rows.map((m) => ({
          id: m.tmdb_id,
          title: m.title,
          year: m.year,
          runtime: m.runtime,
          rating: m.rating,
          votesCount: m.votes_count,
          cert: m.cert,
          genres: Array.isArray(m.genres) ? m.genres : [],
          director: m.director,
          synopsis: m.synopsis,
          cast: Array.isArray(m.cast_members) ? m.cast_members : [],
          poster: m.poster,
          bgImg: m.bg_img,
        }));
      } else {
        deck = deckRes.rows.map((m) => ({
          id: m.tmdb_id,
          title: m.title,
          year: m.year,
          runtime: m.runtime,
          rating: m.rating,
          votesCount: m.votes_count,
          cert: m.cert,
          genres: Array.isArray(m.genres) ? m.genres : [],
          director: m.director,
          synopsis: m.synopsis,
          cast: Array.isArray(m.cast_members) ? m.cast_members : [],
          poster: m.poster,
          bgImg: m.bg_img,
        }));
      }

      const swipesRes = await pool.query<{ tmdb_id: number }>(
        `SELECT tmdb_id FROM swipes WHERE room_id = $1 AND player_id = $2`,
        [room.id, playerId]
      );
      swipedMovieIds = swipesRes.rows.map((r) => r.tmdb_id);
    }

    return NextResponse.json({
      room: {
        id: room.id,
        code: room.code,
        deckSize: room.deck_size,
        endMode: room.end_mode,
        status: room.status,
        winnerMovieId: room.winner_movie_id,
      },
      players: playersRes.rows.map((p) => ({
        id: p.id,
        name: p.nickname,
        initial: (p.nickname.trim().charAt(0) || "G").toUpperCase(),
        isHost: p.is_host,
        status: p.is_host ? "Host" : "Ready",
      })),
      currentPlayerId: playerId,
      isHost: currentPlayer?.is_host ?? room.host_player_id === playerId,
      deck,
      swipedMovieIds,
    });
  } catch (error) {
    console.error("GET /api/rooms/[code] error:", error);
    return NextResponse.json(
      { error: "Failed to load room state" },
      { status: 500 }
    );
  }
}
