import { NextResponse } from "next/server";
import { ensureSchema, getPool } from "@/lib/db";
import { normalizeRoomCode, shuffleArray } from "@/lib/rooms";
import { getPlayerIdFromCookie } from "@/lib/session";
import { getTrendingMoviesDeck } from "@/lib/tmdb";

export async function POST(
  _request: Request,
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

    const pool = getPool();
    const roomCheck = await pool.query<{
      id: string;
      host_player_id: string;
      deck_size: number;
      status: string;
    }>(
      `SELECT id, host_player_id, deck_size, status FROM rooms WHERE code = $1`,
      [code]
    );

    if (roomCheck.rowCount === 0) {
      return NextResponse.json({ error: "Room not found" }, { status: 404 });
    }

    const roomMeta = roomCheck.rows[0];
    if (roomMeta.host_player_id !== playerId) {
      return NextResponse.json(
        { error: "Only the host can start the game." },
        { status: 403 }
      );
    }

    if (roomMeta.status !== "lobby") {
      return NextResponse.json({ status: roomMeta.status });
    }

    // Fetch trending movies from TMDB before opening DB transaction
    const movies = await getTrendingMoviesDeck(roomMeta.deck_size);

    const client = await pool.connect();
    try {
      await client.query("BEGIN");

      const lockedRoom = await client.query<{
        id: string;
        status: string;
      }>(`SELECT id, status FROM rooms WHERE id = $1 FOR UPDATE`, [
        roomMeta.id,
      ]);

      if (lockedRoom.rows[0].status !== "lobby") {
        await client.query("COMMIT");
        return NextResponse.json({ status: lockedRoom.rows[0].status });
      }

      for (let i = 0; i < movies.length; i++) {
        const m = movies[i];
        await client.query(
          `INSERT INTO room_movies (
             room_id, tmdb_id, position, title, year, runtime, rating,
             votes_count, cert, genres, director, synopsis, cast_members,
             poster, bg_img, popularity
           ) VALUES (
             $1, $2, $3, $4, $5, $6, $7,
             $8, $9, $10::jsonb, $11, $12, $13::jsonb,
             $14, $15, $16
           )
           ON CONFLICT (room_id, tmdb_id) DO NOTHING`,
          [
            roomMeta.id,
            m.id,
            i,
            m.title,
            m.year,
            m.runtime,
            m.rating,
            m.votesCount,
            m.cert,
            JSON.stringify(m.genres),
            m.director,
            m.synopsis,
            JSON.stringify(m.cast),
            m.poster,
            m.bgImg,
            m.popularity,
          ]
        );
      }

      const playersRes = await client.query<{ id: string }>(
        `SELECT id FROM players WHERE room_id = $1 AND is_active = true`,
        [roomMeta.id]
      );

      const movieIds = movies.map((m) => m.id);

      for (const player of playersRes.rows) {
        const shuffledIds = shuffleArray(movieIds);
        for (let order = 0; order < shuffledIds.length; order++) {
          await client.query(
            `INSERT INTO player_decks (room_id, player_id, tmdb_id, card_order)
             VALUES ($1, $2, $3, $4)
             ON CONFLICT (room_id, player_id, tmdb_id) DO NOTHING`,
            [roomMeta.id, player.id, shuffledIds[order], order]
          );
        }
      }

      await client.query(
        `UPDATE rooms
         SET status = 'playing', started_at = now()
         WHERE id = $1`,
        [roomMeta.id]
      );

      await client.query("COMMIT");

      return NextResponse.json({
        status: "playing",
        deckCount: movies.length,
      });
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  } catch (error) {
    console.error("POST /api/rooms/[code]/start error:", error);
    return NextResponse.json(
      { error: "Failed to start game" },
      { status: 500 }
    );
  }
}
