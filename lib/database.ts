import "server-only";

import Database from "better-sqlite3";
import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";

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

const globalForDatabase = globalThis as typeof globalThis & {
  hevyDatabase?: Database.Database;
  hevyDatabaseSchemaVersion?: number;
};

const DATABASE_SCHEMA_VERSION = 2;

function createDatabase(): Database.Database {
  const configuredPath = process.env.HEVY_DATABASE_PATH;
  const filePath =
    configuredPath ?? join(process.cwd(), "data", "hevy.sqlite");
  mkdirSync(dirname(filePath), { recursive: true });

  const database = new Database(filePath);
  database.pragma("journal_mode = WAL");
  database.pragma("foreign_keys = ON");
  database.exec(`
    CREATE TABLE IF NOT EXISTS hevy_users (
      hevy_user_id TEXT PRIMARY KEY,
      username TEXT NOT NULL,
      profile_pic TEXT,
      access_token_ciphertext TEXT NOT NULL,
      access_token_iv TEXT NOT NULL,
      access_token_tag TEXT NOT NULL,
      access_expires_at INTEGER NOT NULL,
      refresh_token_ciphertext TEXT NOT NULL,
      refresh_token_iv TEXT NOT NULL,
      refresh_token_tag TEXT NOT NULL,
      updated_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sessions (
      token_hash TEXT PRIMARY KEY,
      hevy_user_id TEXT NOT NULL REFERENCES hevy_users(hevy_user_id) ON DELETE CASCADE,
      expires_at INTEGER NOT NULL
    );

    CREATE INDEX IF NOT EXISTS sessions_user_id_idx
      ON sessions(hevy_user_id);
  `);

  return database;
}

export function getDatabase(): Database.Database {
  if (!globalForDatabase.hevyDatabase) {
    globalForDatabase.hevyDatabase = createDatabase();
  }

  const database = globalForDatabase.hevyDatabase;
  if (globalForDatabase.hevyDatabaseSchemaVersion !== DATABASE_SCHEMA_VERSION) {
    database.exec(`
      CREATE TABLE IF NOT EXISTS routine_baselines (
        hevy_user_id TEXT NOT NULL REFERENCES hevy_users(hevy_user_id) ON DELETE CASCADE,
        routine_id TEXT NOT NULL,
        routine_json TEXT NOT NULL,
        created_at INTEGER NOT NULL,
        PRIMARY KEY (hevy_user_id, routine_id)
      );

      CREATE TABLE IF NOT EXISTS routine_change_gates (
        hevy_user_id TEXT NOT NULL REFERENCES hevy_users(hevy_user_id) ON DELETE CASCADE,
        routine_id TEXT NOT NULL,
        exercise_template_id TEXT NOT NULL,
        changed_at INTEGER NOT NULL,
        PRIMARY KEY (hevy_user_id, routine_id, exercise_template_id)
      );
    `);
    globalForDatabase.hevyDatabaseSchemaVersion = DATABASE_SCHEMA_VERSION;
  }
  return database;
}

export function saveUser(input: SaveUserInput): void {
  getDatabase()
    .prepare(`
      INSERT INTO hevy_users (
        hevy_user_id, username, profile_pic,
        access_token_ciphertext, access_token_iv, access_token_tag,
        access_expires_at,
        refresh_token_ciphertext, refresh_token_iv, refresh_token_tag,
        updated_at
      ) VALUES (
        @userId, @username, @profilePic,
        @accessCiphertext, @accessIv, @accessTag,
        @accessExpiresAt,
        @refreshCiphertext, @refreshIv, @refreshTag,
        @updatedAt
      )
      ON CONFLICT(hevy_user_id) DO UPDATE SET
        username = excluded.username,
        profile_pic = excluded.profile_pic,
        access_token_ciphertext = excluded.access_token_ciphertext,
        access_token_iv = excluded.access_token_iv,
        access_token_tag = excluded.access_token_tag,
        access_expires_at = excluded.access_expires_at,
        refresh_token_ciphertext = excluded.refresh_token_ciphertext,
        refresh_token_iv = excluded.refresh_token_iv,
        refresh_token_tag = excluded.refresh_token_tag,
        updated_at = excluded.updated_at
    `)
    .run({
      userId: input.userId,
      username: input.username,
      profilePic: input.profilePic,
      accessCiphertext: input.accessToken.ciphertext,
      accessIv: input.accessToken.iv,
      accessTag: input.accessToken.tag,
      accessExpiresAt: input.accessExpiresAt,
      refreshCiphertext: input.refreshToken.ciphertext,
      refreshIv: input.refreshToken.iv,
      refreshTag: input.refreshToken.tag,
      updatedAt: Date.now(),
    });
}

export function getStoredUser(userId: string): StoredUser | undefined {
  return getDatabase()
    .prepare("SELECT * FROM hevy_users WHERE hevy_user_id = ?")
    .get(userId) as StoredUser | undefined;
}

export function getStoredProfile(userId: string): StoredProfile | undefined {
  return getDatabase()
    .prepare(
      "SELECT hevy_user_id, username, profile_pic FROM hevy_users WHERE hevy_user_id = ?",
    )
    .get(userId) as StoredProfile | undefined;
}

export function saveRoutineBaselineIfMissing(
  userId: string,
  routineId: string,
  routine: Record<string, unknown>,
): boolean {
  const routineJson = JSON.stringify(routine);
  if (!routineJson) {
    throw new Error("The routine baseline could not be serialized.");
  }

  const result = getDatabase()
    .prepare(`
      INSERT OR IGNORE INTO routine_baselines (
        hevy_user_id, routine_id, routine_json, created_at
      ) VALUES (?, ?, ?, ?)
    `)
    .run(userId, routineId, routineJson, Date.now());
  return result.changes > 0;
}

export function hasRoutineBaseline(
  userId: string,
  routineId: string,
): boolean {
  const row = getDatabase()
    .prepare(
      "SELECT 1 AS available FROM routine_baselines WHERE hevy_user_id = ? AND routine_id = ?",
    )
    .get(userId, routineId) as { available: number } | undefined;
  return row !== undefined;
}

export function getRoutineBaseline(
  userId: string,
  routineId: string,
): Record<string, unknown> | null {
  const row = getDatabase()
    .prepare(
      "SELECT routine_json FROM routine_baselines WHERE hevy_user_id = ? AND routine_id = ?",
    )
    .get(userId, routineId) as { routine_json: string } | undefined;
  if (!row) {
    return null;
  }

  const routine: unknown = JSON.parse(row.routine_json);
  if (typeof routine !== "object" || routine === null || Array.isArray(routine)) {
    throw new Error("The saved routine baseline is invalid.");
  }
  return routine as Record<string, unknown>;
}

export function recordRoutineChangeGates(
  userId: string,
  routineId: string,
  exerciseTemplateIds: string[],
  changedAt = Date.now(),
): void {
  if (exerciseTemplateIds.length === 0) {
    return;
  }

  const database = getDatabase();
  const insert = database.prepare(`
    INSERT INTO routine_change_gates (
      hevy_user_id, routine_id, exercise_template_id, changed_at
    ) VALUES (?, ?, ?, ?)
    ON CONFLICT(hevy_user_id, routine_id, exercise_template_id)
    DO UPDATE SET changed_at = excluded.changed_at
  `);
  const record = database.transaction((exerciseIds: string[]) => {
    for (const exerciseTemplateId of new Set(exerciseIds)) {
      insert.run(userId, routineId, exerciseTemplateId, changedAt);
    }
  });
  record(exerciseTemplateIds);
}

export function getRoutineChangeGates(
  userId: string,
  routineId: string,
): RoutineChangeGate[] {
  return getDatabase()
    .prepare(`
      SELECT exercise_template_id AS exerciseTemplateId, changed_at AS changedAt
      FROM routine_change_gates
      WHERE hevy_user_id = ? AND routine_id = ?
    `)
    .all(userId, routineId) as RoutineChangeGate[];
}

export function updateStoredTokens(
  userId: string,
  accessToken: { ciphertext: string; iv: string; tag: string },
  refreshToken: { ciphertext: string; iv: string; tag: string },
  accessExpiresAt: number,
): void {
  getDatabase()
    .prepare(`
      UPDATE hevy_users SET
        access_token_ciphertext = @accessCiphertext,
        access_token_iv = @accessIv,
        access_token_tag = @accessTag,
        access_expires_at = @accessExpiresAt,
        refresh_token_ciphertext = @refreshCiphertext,
        refresh_token_iv = @refreshIv,
        refresh_token_tag = @refreshTag,
        updated_at = @updatedAt
      WHERE hevy_user_id = @userId
    `)
    .run({
      userId,
      accessCiphertext: accessToken.ciphertext,
      accessIv: accessToken.iv,
      accessTag: accessToken.tag,
      accessExpiresAt,
      refreshCiphertext: refreshToken.ciphertext,
      refreshIv: refreshToken.iv,
      refreshTag: refreshToken.tag,
      updatedAt: Date.now(),
    });
}

export function createStoredSession(
  tokenHash: string,
  userId: string,
  expiresAt: number,
): void {
  const database = getDatabase();
  const insert = database.prepare(
    "INSERT INTO sessions (token_hash, hevy_user_id, expires_at) VALUES (?, ?, ?)",
  );
  const removeExpired = database.prepare(
    "DELETE FROM sessions WHERE expires_at <= ?",
  );

  const create = database.transaction(() => {
    removeExpired.run(Date.now());
    insert.run(tokenHash, userId, expiresAt);
  });
  create();
}

export function getSessionUserId(
  tokenHash: string,
  now: number,
): string | null {
  const database = getDatabase();
  database.prepare("DELETE FROM sessions WHERE expires_at <= ?").run(now);
  const row = database
    .prepare(
      "SELECT hevy_user_id FROM sessions WHERE token_hash = ? AND expires_at > ?",
    )
    .get(tokenHash, now) as { hevy_user_id: string } | undefined;

  return row?.hevy_user_id ?? null;
}

export function deleteStoredSession(tokenHash: string): void {
  getDatabase()
    .prepare("DELETE FROM sessions WHERE token_hash = ?")
    .run(tokenHash);
}
