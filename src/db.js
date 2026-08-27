import { DatabaseSync } from 'node:sqlite';
import bcrypt from 'bcryptjs';

const characters = [
  ['aegis-prime', 'Aegis Prime', 'Quantum shield commander', 'Aegis Armor'],
  ['volt-warden', 'Volt Warden', 'Storm-grid speedster', 'Arc Strider'],
  ['nova-specter', 'Nova Specter', 'Stealth plasma tactician', 'Eclipse Suit'],
  ['titan-forge', 'Titan Forge', 'Heavy exo engineering hero', 'Forge Colossus'],
];

const missions = [
  ['blackout-spire', 'Blackout Spire', 'Disable the rogue reactor before citywide collapse', 'READY'],
  ['orbital-breach', 'Orbital Breach', 'Repel drones boarding the defense ring', 'LOCKED'],
];

export function openDatabase(path) {
  const db = new DatabaseSync(path);
  db.exec('PRAGMA journal_mode = WAL');
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      callsign TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('HERO','DZJ')),
      xp INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS characters (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      bio TEXT NOT NULL,
      suit_name TEXT NOT NULL,
      claimed_by INTEGER UNIQUE REFERENCES users(id),
      claimed_at TEXT
    );
    CREATE TABLE IF NOT EXISTS missions (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      briefing TEXT NOT NULL,
      status TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS mission_sessions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      mission_id TEXT NOT NULL REFERENCES missions(id),
      status TEXT NOT NULL DEFAULT 'LOBBY',
      boss_integrity INTEGER NOT NULL DEFAULT 100,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      completed_at TEXT
    );
    CREATE TABLE IF NOT EXISTS mission_players (
      session_id INTEGER NOT NULL REFERENCES mission_sessions(id),
      user_id INTEGER NOT NULL REFERENCES users(id),
      character_id TEXT NOT NULL REFERENCES characters(id),
      suit_active INTEGER NOT NULL DEFAULT 0,
      energy INTEGER NOT NULL DEFAULT 100,
      PRIMARY KEY (session_id, user_id)
    );
    CREATE TABLE IF NOT EXISTS events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      type TEXT NOT NULL,
      actor_user_id INTEGER REFERENCES users(id),
      mission_session_id INTEGER REFERENCES mission_sessions(id),
      payload TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
  `);

  const insertCharacter = db.prepare('INSERT OR IGNORE INTO characters (id, name, bio, suit_name) VALUES (?, ?, ?, ?)');
  for (const row of characters) insertCharacter.run(...row);
  const insertMission = db.prepare('INSERT OR IGNORE INTO missions (id, name, briefing, status) VALUES (?, ?, ?, ?)');
  for (const row of missions) insertMission.run(...row);

  return db;
}

export function createUser(db, callsign, password, role = 'HERO') {
  const hash = bcrypt.hashSync(password, 12);
  const info = db.prepare('INSERT INTO users (callsign, password_hash, role) VALUES (?, ?, ?)').run(callsign, hash, role);
  return db.prepare('SELECT id, callsign, role, xp FROM users WHERE id = ?').get(info.lastInsertRowid);
}

export function verifyUser(db, callsign, password) {
  const user = db.prepare('SELECT * FROM users WHERE callsign = ?').get(callsign);
  if (!user || !bcrypt.compareSync(password, user.password_hash)) return null;
  return { id: user.id, callsign: user.callsign, role: user.role, xp: user.xp };
}

export function recordEvent(db, type, actorUserId, missionSessionId, payload) {
  return db.prepare('INSERT INTO events (type, actor_user_id, mission_session_id, payload) VALUES (?, ?, ?, ?)')
    .run(type, actorUserId || null, missionSessionId || null, JSON.stringify(payload)).lastInsertRowid;
}
