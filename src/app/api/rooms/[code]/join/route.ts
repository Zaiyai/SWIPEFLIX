import { NextResponse } from "next/server";
import { ensureSchema, getPool } from "@/lib/db";
import {
  MAX_PLAYERS,
  normalizeRoomCode,
  sanitizeNickname,
} from "@/lib/rooms";
import { getOrCreatePlayerId } from "@/lib/session";

export async function POST(
  request: Request,
  context: { params: Promise<{ code: string }> }
) {
  try {
    await ensureSchema();
    const { code: rawCode } = await context.params;
    const code = normalizeRoomCode(rawCode);
    const playerId = await getOrCreatePlayerId();

    const body = (await request.json().catch(() => ({}))) as {
      nickname?: string;
    };
    const nickname = sanitizeNickname(body.nickname);

    const pool = getPool();
    const client = await pool.connect();

    try {
      await client.query("BEGIN");

      const roomRes = await client.query<{
        id: string;
        code: string;
        status: string;
        deck_size: number;
        end_mode: string;
        host_player_id: string;
      }>(
        `SELECT id, code, status, deck_size, end_mode, host_player_id
         FROM rooms
         WHERE code = $1
         FOR UPDATE`,
        [code]
      );

      if (roomRes.rowCount === 0) {
        await client.query("ROLLBACK");
        return NextResponse.json(
          { error: `Room ${code} was not found.` },
          { status: 404 }
        );
      }

      const room = roomRes.rows[0];

      const existingPlayer = await client.query<{ is_host: boolean }>(
        `SELECT is_host FROM players WHERE room_id = $1 AND id = $2`,
        [room.id, playerId]
      );

      if (room.status !== "lobby" && existingPlayer.rowCount === 0) {
        await client.query("ROLLBACK");
        return NextResponse.json(
          { error: "This watch party has already started." },
          { status: 409 }
        );
      }

      if (existingPlayer.rowCount === 0) {
        const countRes = await client.query<{ cnt: string }>(
          `SELECT COUNT(*) AS cnt FROM players WHERE room_id = $1 AND is_active = true`,
          [room.id]
        );
        const activeCount = parseInt(countRes.rows[0]?.cnt || "0", 10);
        if (activeCount >= MAX_PLAYERS) {
          await client.query("ROLLBACK");
          return NextResponse.json(
            { error: "This room is full (max 8 players)." },
            { status: 409 }
          );
        }
      }

      const isHost =
        existingPlayer.rows[0]?.is_host ?? room.host_player_id === playerId;

      await client.query(
        `INSERT INTO players (id, room_id, nickname, is_host, is_active, last_seen_at)
         VALUES ($1, $2, $3, $4, true, now())
         ON CONFLICT (room_id, id) DO UPDATE
           SET nickname = EXCLUDED.nickname,
               is_active = true,
               last_seen_at = now()`,
        [playerId, room.id, nickname, isHost]
      );

      await client.query("COMMIT");

      return NextResponse.json({
        room: {
          id: room.id,
          code: room.code,
          status: room.status,
          deckSize: room.deck_size,
          endMode: room.end_mode,
        },
        player: {
          id: playerId,
          nickname,
          isHost,
        },
      });
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  } catch (error) {
    console.error("POST /api/rooms/[code]/join error:", error);
    return NextResponse.json(
      { error: "Failed to join room" },
      { status: 500 }
    );
  }
}
