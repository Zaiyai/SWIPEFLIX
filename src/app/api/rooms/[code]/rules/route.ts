import { NextResponse } from "next/server";
import { ensureSchema, getPool } from "@/lib/db";
import { normalizeRoomCode } from "@/lib/rooms";
import { getPlayerIdFromCookie } from "@/lib/session";

export async function PATCH(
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
      deckSize?: number;
      endMode?: string;
    };

    const deckSize =
      typeof body.deckSize === "number"
        ? Math.max(10, Math.min(30, Math.round(body.deckSize)))
        : 20;
    const endMode = body.endMode === "all-deck" ? "all-deck" : "first-match";

    const pool = getPool();
    const result = await pool.query<{
      code: string;
      deck_size: number;
      end_mode: string;
    }>(
      `UPDATE rooms
       SET deck_size = $1, end_mode = $2
       WHERE code = $3 AND host_player_id = $4 AND status = 'lobby'
       RETURNING code, deck_size, end_mode`,
      [deckSize, endMode, code, playerId]
    );

    if (result.rowCount === 0) {
      return NextResponse.json(
        { error: "Only the host can update rules before the game starts." },
        { status: 403 }
      );
    }

    return NextResponse.json({
      room: {
        code: result.rows[0].code,
        deckSize: result.rows[0].deck_size,
        endMode: result.rows[0].end_mode,
      },
    });
  } catch (error) {
    console.error("PATCH /api/rooms/[code]/rules error:", error);
    return NextResponse.json(
      { error: "Failed to update rules" },
      { status: 500 }
    );
  }
}
