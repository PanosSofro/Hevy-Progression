import "server-only";

import { neon, type NeonQueryFunction } from "@neondatabase/serverless";

export interface StoredUser {
  hevy_user_id: string;
  username: string;
  profile_pic: string | null;
  access_token_ciphertext: string;
  access_token_iv: string;
  access_token_tag: string;
  access_expires_at: number;
  refresh_token_ciphertext: string;
  refresh_token_iv: string;
  refresh_token_tag: string;
}

export interface StoredProfile {
  hevy_user_id: string;
  username: string;
  profile_pic: string | null;
}

interface SaveUserInput {
  userId: string;
  username: string;
  profilePic: string | null;
  accessToken: { ciphertext: string; iv: string; tag: string };
  refreshToken: { ciphertext: string; iv: string; tag: string };
  accessExpiresAt: number;
}

export interface RoutineChangeGate {
  exerciseTemplateId: string;
  changedAt: number;
}

let database: NeonQueryFunction<false, false> | undefined;
let schemaReady: Promise<void> | undefined;

function getDatabase(): NeonQueryFunction<false, false> {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error("DATABASE_URL is required");
  }

  database ??= neon(connectionString);
  return database;
}

async function ensureSchema(): Promise<void> {
  if (!schemaReady) {
    const sql = getDatabase();
    schemaReady = (async () => {
      await sql`CREATE TABLE IF NOT EXISTS hevy_users (
        hevy_user_id TEXT PRIMARY KEY,
        username TEXT NOT NULL,
        profile_pic TEXT,
        access_token_ciphertext TEXT NOT NULL,
        access_token_iv TEXT NOT NULL,
        access_token_tag TEXT NOT NULL,
        access_expires_at DOUBLE PRECISION NOT NULL,
        refresh_token_ciphertext TEXT NOT NULL,
        refresh_token_iv TEXT NOT NULL,
        refresh_token_tag TEXT NOT NULL,
        updated_at DOUBLE PRECISION NOT NULL
      )`;
      await sql`CREATE TABLE IF NOT EXISTS sessions (
        token_hash TEXT PRIMARY KEY,
        hevy_user_id TEXT NOT NULL REFERENCES hevy_users(hevy_user_id) ON DELETE CASCADE,
        expires_at DOUBLE PRECISION NOT NULL
      )`;
      await sql`CREATE INDEX IF NOT EXISTS sessions_user_id_idx ON sessions(hevy_user_id)`;
      await sql`CREATE TABLE IF NOT EXISTS routine_baselines (
        hevy_user_id TEXT NOT NULL REFERENCES hevy_users(hevy_user_id) ON DELETE CASCADE,
        routine_id TEXT NOT NULL,
        routine_json TEXT NOT NULL,
        created_at DOUBLE PRECISION NOT NULL,
        PRIMARY KEY (hevy_user_id, routine_id)
      )`;
      await sql`CREATE TABLE IF NOT EXISTS routine_change_gates (
        hevy_user_id TEXT NOT NULL REFERENCES hevy_users(hevy_user_id) ON DELETE CASCADE,
        routine_id TEXT NOT NULL,
        exercise_template_id TEXT NOT NULL,
        changed_at DOUBLE PRECISION NOT NULL,
        PRIMARY KEY (hevy_user_id, routine_id, exercise_template_id)
      )`;
    })().catch((error: unknown) => {
      schemaReady = undefined;
      throw error;
    });
  }

  await schemaReady;
}

export async function saveUser(input: SaveUserInput): Promise<void> {
  await ensureSchema();
  const sql = getDatabase();
  await sql`INSERT INTO hevy_users (
    hevy_user_id, username, profile_pic,
    access_token_ciphertext, access_token_iv, access_token_tag,
    access_expires_at,
    refresh_token_ciphertext, refresh_token_iv, refresh_token_tag,
    updated_at
  ) VALUES (
    ${input.userId}, ${input.username}, ${input.profilePic},
    ${input.accessToken.ciphertext}, ${input.accessToken.iv}, ${input.accessToken.tag},
    ${input.accessExpiresAt},
    ${input.refreshToken.ciphertext}, ${input.refreshToken.iv}, ${input.refreshToken.tag},
    ${Date.now()}
  )
  ON CONFLICT (hevy_user_id) DO UPDATE SET
    username = EXCLUDED.username,
    profile_pic = EXCLUDED.profile_pic,
    access_token_ciphertext = EXCLUDED.access_token_ciphertext,
    access_token_iv = EXCLUDED.access_token_iv,
    access_token_tag = EXCLUDED.access_token_tag,
    access_expires_at = EXCLUDED.access_expires_at,
    refresh_token_ciphertext = EXCLUDED.refresh_token_ciphertext,
    refresh_token_iv = EXCLUDED.refresh_token_iv,
    refresh_token_tag = EXCLUDED.refresh_token_tag,
    updated_at = EXCLUDED.updated_at`;
}

export async function getStoredUser(userId: string): Promise<StoredUser | undefined> {
  await ensureSchema();
  const rows = await getDatabase()`SELECT * FROM hevy_users WHERE hevy_user_id = ${userId} LIMIT 1`;
  return rows[0] as StoredUser | undefined;
}

export async function getStoredProfile(userId: string): Promise<StoredProfile | undefined> {
  await ensureSchema();
  const rows = await getDatabase()`
    SELECT hevy_user_id, username, profile_pic
    FROM hevy_users WHERE hevy_user_id = ${userId} LIMIT 1
  `;
  return rows[0] as StoredProfile | undefined;
}

export async function saveRoutineBaselineIfMissing(
  userId: string,
  routineId: string,
  routine: Record<string, unknown>,
): Promise<boolean> {
  const routineJson = JSON.stringify(routine);
  if (!routineJson) {
    throw new Error("The routine baseline could not be serialized.");
  }

  await ensureSchema();
  const rows = await getDatabase()`
    INSERT INTO routine_baselines (hevy_user_id, routine_id, routine_json, created_at)
    VALUES (${userId}, ${routineId}, ${routineJson}, ${Date.now()})
    ON CONFLICT (hevy_user_id, routine_id) DO NOTHING
    RETURNING routine_id
  `;
  return rows.length > 0;
}

export async function hasRoutineBaseline(userId: string, routineId: string): Promise<boolean> {
  await ensureSchema();
  const rows = await getDatabase()`
    SELECT 1 AS available FROM routine_baselines
    WHERE hevy_user_id = ${userId} AND routine_id = ${routineId} LIMIT 1
  `;
  return rows.length > 0;
}

export async function getRoutineBaseline(
  userId: string,
  routineId: string,
): Promise<Record<string, unknown> | null> {
  await ensureSchema();
  const rows = await getDatabase()`
    SELECT routine_json FROM routine_baselines
    WHERE hevy_user_id = ${userId} AND routine_id = ${routineId} LIMIT 1
  `;
  const row = rows[0] as { routine_json: string } | undefined;
  if (!row) {
    return null;
  }

  const routine: unknown = JSON.parse(row.routine_json);
  if (typeof routine !== "object" || routine === null || Array.isArray(routine)) {
    throw new Error("The saved routine baseline is invalid.");
  }
  return routine as Record<string, unknown>;
}

export async function recordRoutineChangeGates(
  userId: string,
  routineId: string,
  exerciseTemplateIds: string[],
  changedAt = Date.now(),
): Promise<void> {
  if (exerciseTemplateIds.length === 0) {
    return;
  }

  await ensureSchema();
  const sql = getDatabase();
  await sql.transaction(
    [...new Set(exerciseTemplateIds)].map((exerciseTemplateId) => sql`
      INSERT INTO routine_change_gates (hevy_user_id, routine_id, exercise_template_id, changed_at)
      VALUES (${userId}, ${routineId}, ${exerciseTemplateId}, ${changedAt})
      ON CONFLICT (hevy_user_id, routine_id, exercise_template_id)
      DO UPDATE SET changed_at = EXCLUDED.changed_at
    `),
  );
}

export async function getRoutineChangeGates(
  userId: string,
  routineId: string,
): Promise<RoutineChangeGate[]> {
  await ensureSchema();
  const rows = await getDatabase()`
    SELECT exercise_template_id AS "exerciseTemplateId", changed_at AS "changedAt"
    FROM routine_change_gates
    WHERE hevy_user_id = ${userId} AND routine_id = ${routineId}
  `;
  return rows as RoutineChangeGate[];
}

export async function updateStoredTokens(
  userId: string,
  accessToken: { ciphertext: string; iv: string; tag: string },
  refreshToken: { ciphertext: string; iv: string; tag: string },
  accessExpiresAt: number,
): Promise<void> {
  await ensureSchema();
  await getDatabase()`
    UPDATE hevy_users SET
      access_token_ciphertext = ${accessToken.ciphertext},
      access_token_iv = ${accessToken.iv},
      access_token_tag = ${accessToken.tag},
      access_expires_at = ${accessExpiresAt},
      refresh_token_ciphertext = ${refreshToken.ciphertext},
      refresh_token_iv = ${refreshToken.iv},
      refresh_token_tag = ${refreshToken.tag},
      updated_at = ${Date.now()}
    WHERE hevy_user_id = ${userId}
  `;
}

export async function createStoredSession(
  tokenHash: string,
  userId: string,
  expiresAt: number,
): Promise<void> {
  await ensureSchema();
  const sql = getDatabase();
  await sql.transaction([
    sql`DELETE FROM sessions WHERE expires_at <= ${Date.now()}`,
    sql`INSERT INTO sessions (token_hash, hevy_user_id, expires_at)
      VALUES (${tokenHash}, ${userId}, ${expiresAt})`,
  ]);
}

export async function getSessionUserId(tokenHash: string, now: number): Promise<string | null> {
  await ensureSchema();
  const sql = getDatabase();
  const rows = await sql.transaction([
    sql`DELETE FROM sessions WHERE expires_at <= ${now}`,
    sql`SELECT hevy_user_id FROM sessions
      WHERE token_hash = ${tokenHash} AND expires_at > ${now} LIMIT 1`,
  ]);
  const row = rows[1][0] as { hevy_user_id: string } | undefined;
  return row?.hevy_user_id ?? null;
}

export async function deleteStoredSession(tokenHash: string): Promise<void> {
  await ensureSchema();
  await getDatabase()`DELETE FROM sessions WHERE token_hash = ${tokenHash}`;
}
