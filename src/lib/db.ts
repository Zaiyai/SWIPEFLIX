import { Pool, neon } from "@neondatabase/serverless";

let poolInstance: Pool | null = null;
let schemaReadyPromise: Promise<void> | null = null;

function getConnectionString(): string {
  const url = process.env.DATABASE_URL_POOLED || process.env.DATABASE_URL;
  if (!url) {
    throw new Error(
      "Missing DATABASE_URL or DATABASE_URL_POOLED environment variable"
    );
  }
  return url;
}

export function getSql() {
  return neon(getConnectionString());
}

export function getPool(): Pool {
  if (!poolInstance) {
    poolInstance = new Pool({ connectionString: getConnectionString() });
  }
  return poolInstance;
}

/**
 * Ensures all Swipeflix tables and indexes exist in Neon Postgres.
 * Safe to call on every cold start; memoized per server process.
 */
export async function ensureSchema(): Promise<void> {
  if (!schemaReadyPromise) {
    schemaReadyPromise = (async () => {
      const pool = getPool();
      await pool.query(`
        CREATE TABLE IF NOT EXISTS rooms (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          code TEXT UNIQUE NOT NULL,
          host_player_id UUID NOT NULL,
          deck_size INTEGER NOT NULL DEFAULT 20 CHECK (deck_size BETWEEN 10 AND 30),
          end_mode TEXT NOT NULL DEFAULT 'first-match' CHECK (end_mode IN ('first-match', 'all-deck')),
          status TEXT NOT NULL DEFAULT 'lobby' CHECK (status IN ('lobby', 'playing', 'finished')),
          winner_movie_id INTEGER,
          matched_at TIMESTAMPTZ,
          created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
          started_at TIMESTAMPTZ,
          finished_at TIMESTAMPTZ
        );

        CREATE TABLE IF NOT EXISTS players (
          id UUID NOT NULL,
          room_id UUID NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
          nickname TEXT NOT NULL,
          is_host BOOLEAN NOT NULL DEFAULT false,
          is_active BOOLEAN NOT NULL DEFAULT true,
          last_seen_at TIMESTAMPTZ NOT NULL DEFAULT now(),
          joined_at TIMESTAMPTZ NOT NULL DEFAULT now(),
          PRIMARY KEY (room_id, id)
        );

        CREATE TABLE IF NOT EXISTS room_movies (
          room_id UUID NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
          tmdb_id INTEGER NOT NULL,
          position INTEGER NOT NULL,
          title TEXT NOT NULL,
          year TEXT NOT NULL,
          runtime TEXT NOT NULL,
          rating TEXT NOT NULL,
          votes_count TEXT NOT NULL,
          cert TEXT NOT NULL,
          genres JSONB NOT NULL DEFAULT '[]'::jsonb,
          director TEXT NOT NULL,
          synopsis TEXT NOT NULL,
          cast_members JSONB NOT NULL DEFAULT '[]'::jsonb,
          poster TEXT NOT NULL,
          bg_img TEXT NOT NULL,
          popularity DOUBLE PRECISION NOT NULL DEFAULT 0,
          PRIMARY KEY (room_id, tmdb_id)
        );

        CREATE TABLE IF NOT EXISTS player_decks (
          room_id UUID NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
          player_id UUID NOT NULL,
          tmdb_id INTEGER NOT NULL,
          card_order INTEGER NOT NULL,
          PRIMARY KEY (room_id, player_id, tmdb_id),
          FOREIGN KEY (room_id, player_id) REFERENCES players(room_id, id) ON DELETE CASCADE,
          FOREIGN KEY (room_id, tmdb_id) REFERENCES room_movies(room_id, tmdb_id) ON DELETE CASCADE
        );

        CREATE TABLE IF NOT EXISTS swipes (
          room_id UUID NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
          player_id UUID NOT NULL,
          tmdb_id INTEGER NOT NULL,
          direction TEXT NOT NULL CHECK (direction IN ('pass', 'watch')),
          created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
          PRIMARY KEY (room_id, player_id, tmdb_id),
          FOREIGN KEY (room_id, player_id) REFERENCES players(room_id, id) ON DELETE CASCADE,
          FOREIGN KEY (room_id, tmdb_id) REFERENCES room_movies(room_id, tmdb_id) ON DELETE CASCADE
        );

        CREATE INDEX IF NOT EXISTS idx_players_room_active
          ON players (room_id, is_active, joined_at);
        CREATE INDEX IF NOT EXISTS idx_player_decks_order
          ON player_decks (room_id, player_id, card_order);
        CREATE INDEX IF NOT EXISTS idx_swipes_room_movie
          ON swipes (room_id, tmdb_id, direction);
      `);
    })().catch((err) => {
      schemaReadyPromise = null;
      throw err;
    });
  }
  return schemaReadyPromise;
}
