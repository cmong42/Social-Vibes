import { DatabaseSync } from 'node:sqlite';

export function createDatabase(path = process.env.SOCIAL_VIBES_DB_PATH || 'social-vibes.sqlite') {
  const db = new DatabaseSync(path);
  db.exec(`
    PRAGMA foreign_keys = ON;
    CREATE TABLE IF NOT EXISTS chat_turns (
      id INTEGER PRIMARY KEY,
      profile_name TEXT NOT NULL,
      user_message TEXT NOT NULL,
      assistant_message TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS chat_turns_profile_created
      ON chat_turns(profile_name, created_at, id);
    CREATE TABLE IF NOT EXISTS bulletin_posts (
      id TEXT PRIMARY KEY,
      personality TEXT NOT NULL,
      text TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS bulletin_posts_created
      ON bulletin_posts(created_at DESC, id DESC);
    CREATE TABLE IF NOT EXISTS bulletin_reactions (
      post_id TEXT NOT NULL REFERENCES bulletin_posts(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL,
      name TEXT NOT NULL,
      counts TEXT NOT NULL,
      PRIMARY KEY (post_id, user_id)
    );
    CREATE TABLE IF NOT EXISTS bulletin_comments (
      id INTEGER PRIMARY KEY,
      post_id TEXT NOT NULL REFERENCES bulletin_posts(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL,
      name TEXT NOT NULL,
      text TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS bulletin_comments_post
      ON bulletin_comments(post_id, id);
    CREATE TABLE IF NOT EXISTS user_profiles (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      description TEXT NOT NULL,
      photo TEXT,
      initials TEXT NOT NULL
    );
  `);
  return db;
}
