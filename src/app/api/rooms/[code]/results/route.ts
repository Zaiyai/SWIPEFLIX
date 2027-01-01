import { NextResponse } from "next/server";
import { ensureSchema, getPool } from "@/lib/db";
import { normalizeRoomCode } from "@/lib/rooms";

export async function GET(
  _request: Request,
  context: { params: Promise<{ code: string }> }
) {
  try {
    await ensureSchema();
    const { code: rawCode } = await context.params;
    const code = normalizeRoomCode(rawCode);

    const pool = getPool();
    const roomRes = await pool.query<{
      id: string;
      code: string;
      status: string;
      end_mode: string;
      winner_movie_id: number | null;
    }>(
      `SELECT id, code, status, end_mode, winner_movie_id
       FROM rooms
       WHERE code = $1`,
      [code]
    );

    if (roomRes.rowCount === 0) {
      return NextResponse.json({ error: "Room not found" }, { status: 404 });
    }

    const room = roomRes.rows[0];

    const activePlayersRes = await pool.query<{ id: string }>(
      `SELECT id FROM players WHERE room_id = $1 AND is_active = true`,
      [room.id]
    );
    const totalPlayers = Math.max(1, activePlayersRes.rowCount ?? 1);

    const rankedRes = await pool.query<{
      tmdb_id: number;
      title: string;
      year: string;
      runtime: string;
      rating: string;
      cert: string;
      genres: string[];
      poster: string;
      popularity: number;
      watch_votes: string;
    }>(
      `SELECT rm.tmdb_id,
              rm.title,
              rm.year,
              rm.runtime,
              rm.rating,
              rm.cert,
              rm.genres,
              rm.poster,
              rm.popularity,
              COUNT(s.player_id) FILTER (WHERE s.direction = 'watch') AS watch_votes
       FROM room_movies rm
       LEFT JOIN swipes s
         ON s.room_id = rm.room_id
        AND s.tmdb_id = rm.tmdb_id
       WHERE rm.room_id = $1
       GROUP BY rm.tmdb_id, rm.title, rm.year, rm.runtime, rm.rating, rm.cert, rm.genres, rm.poster, rm.popularity, rm.position
       ORDER BY
         (rm.tmdb_id = $2) DESC,
         watch_votes DESC,
         rm.popularity DESC,
         rm.position ASC`,
      [room.id, room.winner_movie_id ?? -1]
    );

    const movies = rankedRes.rows.map((row, idx) => {
      const votes = parseInt(row.watch_votes || "0", 10);
      const genres = Array.isArray(row.genres) ? row.genres : [];
      return {
        rank: idx + 1,
        id: row.tmdb_id,
        title: row.title,
        year: row.year,
        runtime: row.runtime,
        rating: row.rating,
        cert: row.cert,
        genres: genres.join(", ") || "Trending",
        votes,
        totalVotes: totalPlayers,
        poster: row.poster,
        isUnanimous:
          room.winner_movie_id === row.tmdb_id || votes >= totalPlayers,
      };
    });

    const winner = movies[0] ?? null;
    const runnerUps = movies.slice(1, 6);

    return NextResponse.json({
      room: {
        code: room.code,
        status: room.status,
        endMode: room.end_mode,
        hasUnanimousMatch:
          room.winner_movie_id !== null ||
          Boolean(winner && winner.votes >= totalPlayers),
      },
      totalPlayers,
      winner,
      runnerUps,
    });
  } catch (error) {
    console.error("GET /api/rooms/[code]/results error:", error);
    return NextResponse.json(
      { error: "Failed to load results" },
      { status: 500 }
    );
  }
}
