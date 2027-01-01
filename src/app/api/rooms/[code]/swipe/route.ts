import { NextResponse } from "next/server";
import { ensureSchema, getPool } from "@/lib/db";
import { normalizeRoomCode } from "@/lib/rooms";
import { getPlayerIdFromCookie } from "@/lib/session";

export async function POST(
  request: Request,
  context: { params: Promise<{ code: string }> }
) {
  try {
    await ensureSchema();
    const { code: rawCode } = await context.params;
    const code = normalizeRoomCode(rawCode);
    const playerId = await getPlayerIdFromCookie();

    if (!playerId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = (await request.json().catch(() => ({}))) as {
      movieId?: number;
      direction?: string;
    };

    const movieId = Number(body.movieId);
    const direction = body.direction === "watch" ? "watch" : "pass";

    if (!Number.isInteger(movieId) || movieId <= 0) {
      return NextResponse.json({ error: "Invalid movieId" }, { status: 400 });
    }

    const pool = getPool();
    const client = await pool.connect();

    try {
      await client.query("BEGIN");

      const roomRes = await client.query<{
        id: string;
        status: "lobby" | "playing" | "finished";
        end_mode: "first-match" | "all-deck";
        winner_movie_id: number | null;
      }>(
        `SELECT id, status, end_mode, winner_movie_id
         FROM rooms
         WHERE code = $1
         FOR UPDATE`,
        [code]
      );

      if (roomRes.rowCount === 0) {
        await client.query("ROLLBACK");
        return NextResponse.json({ error: "Room not found" }, { status: 404 });
      }

      const room = roomRes.rows[0];

      if (room.status === "lobby") {
        await client.query("ROLLBACK");
        return NextResponse.json(
          { error: "Game has not started yet." },
          { status: 409 }
        );
      }

      await client.query(
        `UPDATE players
         SET last_seen_at = now(), is_active = true
         WHERE room_id = $1 AND id = $2`,
        [room.id, playerId]
      );

      let nextStatus = room.status;
      let winnerMovieId = room.winner_movie_id;

      if (room.status === "playing") {
        await client.query(
          `INSERT INTO swipes (room_id, player_id, tmdb_id, direction)
           VALUES ($1, $2, $3, $4)
           ON CONFLICT (room_id, player_id, tmdb_id) DO NOTHING`,
          [room.id, playerId, movieId, direction]
        );

        const activePlayersRes = await client.query<{ id: string }>(
          `SELECT id FROM players WHERE room_id = $1 AND is_active = true`,
          [room.id]
        );
        const activePlayerIds = activePlayersRes.rows.map((r) => r.id);
        const activeCount = activePlayerIds.length;

        if (direction === "watch" && activeCount > 0) {
          const matchCountRes = await client.query<{ cnt: string }>(
            `SELECT COUNT(*) AS cnt
             FROM swipes
             WHERE room_id = $1
               AND tmdb_id = $2
               AND direction = 'watch'
               AND player_id = ANY($3::uuid[])`,
            [room.id, movieId, activePlayerIds]
          );
          const watchCount = parseInt(matchCountRes.rows[0]?.cnt || "0", 10);

          if (watchCount >= activeCount) {
            if (room.end_mode === "first-match") {
              nextStatus = "finished";
              winnerMovieId = movieId;
              await client.query(
                `UPDATE rooms
                 SET status = 'finished',
                     winner_movie_id = $2,
                     matched_at = now(),
                     finished_at = now()
                 WHERE id = $1`,
                [room.id, movieId]
              );
            } else if (winnerMovieId === null) {
              winnerMovieId = movieId;
              await client.query(
                `UPDATE rooms
                 SET winner_movie_id = $2,
                     matched_at = now()
                 WHERE id = $1 AND winner_movie_id IS NULL`,
                [room.id, movieId]
              );
            }
          }
        }

        if (nextStatus === "playing" && activeCount > 0) {
          const deckCountRes = await client.query<{ cnt: string }>(
            `SELECT COUNT(*) AS cnt FROM room_movies WHERE room_id = $1`,
            [room.id]
          );
          const totalMovies = parseInt(deckCountRes.rows[0]?.cnt || "0", 10);

          const totalSwipesRes = await client.query<{ cnt: string }>(
            `SELECT COUNT(*) AS cnt
             FROM swipes
             WHERE room_id = $1
               AND player_id = ANY($2::uuid[])`,
            [room.id, activePlayerIds]
          );
          const totalSwipes = parseInt(totalSwipesRes.rows[0]?.cnt || "0", 10);

          if (totalMovies > 0 && totalSwipes >= activeCount * totalMovies) {
            nextStatus = "finished";
            await client.query(
              `UPDATE rooms
               SET status = 'finished',
                   finished_at = now()
               WHERE id = $1`,
              [room.id]
            );
          }
        }
      }

      const mySwipesRes = await client.query<{ cnt: string }>(
        `SELECT COUNT(*) AS cnt FROM swipes WHERE room_id = $1 AND player_id = $2`,
        [room.id, playerId]
      );

      await client.query("COMMIT");

      return NextResponse.json({
        recorded: true,
        status: nextStatus,
        winnerMovieId,
        swipedCount: parseInt(mySwipesRes.rows[0]?.cnt || "0", 10),
      });
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  } catch (error) {
    console.error("POST /api/rooms/[code]/swipe error:", error);
    return NextResponse.json(
      { error: "Failed to record swipe" },
      { status: 500 }
    );
  }
}
