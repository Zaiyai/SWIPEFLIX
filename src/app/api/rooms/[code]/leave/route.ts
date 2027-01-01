import { NextResponse } from "next/server";
import { ensureSchema, getPool } from "@/lib/db";
import { normalizeRoomCode } from "@/lib/rooms";
import { getPlayerIdFromCookie } from "@/lib/session";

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
      return NextResponse.json({ ok: true });
    }

    const pool = getPool();
    const roomRes = await pool.query<{ id: string; status: string }>(
      `SELECT id, status FROM rooms WHERE code = $1`,
      [code]
    );

    if (roomRes.rowCount === 0) {
      return NextResponse.json({ ok: true });
    }

    const room = roomRes.rows[0];

    if (room.status === "lobby") {
      await pool.query(
        `DELETE FROM players WHERE room_id = $1 AND id = $2`,
        [room.id, playerId]
      );
    } else {
      await pool.query(
        `UPDATE players SET is_active = false WHERE room_id = $1 AND id = $2`,
        [room.id, playerId]
      );
    }

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("POST /api/rooms/[code]/leave error:", error);
    return NextResponse.json(
      { error: "Failed to leave room" },
      { status: 500 }
    );
  }
}
