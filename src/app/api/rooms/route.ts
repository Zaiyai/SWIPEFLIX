import { NextResponse } from "next/server";
import { ensureSchema, getPool } from "@/lib/db";
import {
  generateRoomCode,
  normalizeRoomCode,
  sanitizeNickname,
} from "@/lib/rooms";
import { getOrCreatePlayerId } from "@/lib/session";

export async function POST(request: Request) {
  try {
    await ensureSchema();
    const playerId = await getOrCreatePlayerId();

    const body = (await request.json().catch(() => ({}))) as {
      nickname?: string;
      code?: string;
      deckSize?: number;
      endMode?: string;
    };

    const nickname = sanitizeNickname(body.nickname);
    const deckSize =
      typeof body.deckSize === "number"
        ? Math.max(10, Math.min(30, Math.round(body.deckSize)))
        : 20;
    const endMode = body.endMode === "all-deck" ? "all-deck" : "first-match";

    const pool = getPool();
    const client = await pool.connect();

    try {
      await client.query("BEGIN");

      let roomCode = body.code ? normalizeRoomCode(body.code) : "";
      let roomRow: { id: string; code: string } | null = null;

      for (let attempt = 0; attempt < 5; attempt++) {
        const candidate = roomCode || generateRoomCode();
        const existing = await client.query(
          `SELECT id FROM rooms WHERE code = $1`,
          [candidate]
        );
        if (existing.rowCount === 0) {
          const inserted = await client.query<{ id: string; code: string }>(
            `INSERT INTO rooms (code, host_player_id, deck_size, end_mode, status)
             VALUES ($1, $2, $3, $4, 'lobby')
             RETURNING id, code`,
            [candidate, playerId, deckSize, endMode]
          );
          roomRow = inserted.rows[0];
          break;
        }
        roomCode = "";
      }

      if (!roomRow) {
        await client.query("ROLLBACK");
        return NextResponse.json(
          { error: "Could not allocate a unique room code. Please retry." },
          { status: 503 }
        );
      }

      await client.query(
        `INSERT INTO players (id, room_id, nickname, is_host, is_active, last_seen_at)
         VALUES ($1, $2, $3, true, true, now())
         ON CONFLICT (room_id, id) DO UPDATE
           SET nickname = EXCLUDED.nickname,
               is_host = true,
               is_active = true,
               last_seen_at = now()`,
        [playerId, roomRow.id, nickname]
      );

      await client.query("COMMIT");

      return NextResponse.json(
        {
          room: {
            id: roomRow.id,
            code: roomRow.code,
            deckSize,
            endMode,
            status: "lobby",
          },
          player: {
            id: playerId,
            nickname,
            isHost: true,
          },
        },
        { status: 201 }
      );
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  } catch (error) {
    console.error("POST /api/rooms error:", error);
    return NextResponse.json(
      { error: "Failed to create room" },
      { status: 500 }
    );
  }
}
