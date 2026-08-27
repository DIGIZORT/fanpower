export function claimCharacter(db, userId, characterId) {
  const current = db.prepare('SELECT id FROM characters WHERE claimed_by = ?').get(userId);
  if (current) throw new Error('User already controls a character.');
  const result = db.prepare('UPDATE characters SET claimed_by = ?, claimed_at = CURRENT_TIMESTAMP WHERE id = ? AND claimed_by IS NULL').run(userId, characterId);
  if (result.changes !== 1) throw new Error('Character is unavailable or already claimed.');
  return db.prepare('SELECT * FROM characters WHERE id = ?').get(characterId);
}

export function enterMission(db, userId, missionId) {
  const character = db.prepare('SELECT id FROM characters WHERE claimed_by = ?').get(userId);
  if (!character) throw new Error('Claim a character before entering a mission.');
  const mission = db.prepare('SELECT * FROM missions WHERE id = ? AND status = ?').get(missionId, 'READY');
  if (!mission) throw new Error('Mission is not ready.');
  let session = db.prepare('SELECT * FROM mission_sessions WHERE mission_id = ? AND status IN (?, ?) ORDER BY id DESC').get(missionId, 'LOBBY', 'ACTIVE');
  if (!session) {
    const id = db.prepare('INSERT INTO mission_sessions (mission_id) VALUES (?)').run(missionId).lastInsertRowid;
    session = db.prepare('SELECT * FROM mission_sessions WHERE id = ?').get(id);
  }
  db.prepare('INSERT OR IGNORE INTO mission_players (session_id, user_id, character_id) VALUES (?, ?, ?)').run(session.id, userId, character.id);
  return session;
}

export function suitUp(db, userId, sessionId) {
  const result = db.prepare('UPDATE mission_players SET suit_active = 1 WHERE session_id = ? AND user_id = ?').run(sessionId, userId);
  if (result.changes !== 1) throw new Error('Join the mission before suit activation.');
  db.prepare('UPDATE mission_sessions SET status = ? WHERE id = ? AND status = ?').run('ACTIVE', sessionId, 'LOBBY');
  return db.prepare('SELECT * FROM mission_players WHERE session_id = ? AND user_id = ?').get(sessionId, userId);
}

export function usePower(db, userId, sessionId, power) {
  const player = db.prepare('SELECT * FROM mission_players WHERE session_id = ? AND user_id = ? AND suit_active = 1').get(sessionId, userId);
  if (!player) throw new Error('Suit must be active before using powers.');
  const damage = power === 'ultimate' ? 35 : 15;
  const session = db.prepare('SELECT * FROM mission_sessions WHERE id = ?').get(sessionId);
  const boss = Math.max(0, session.boss_integrity - damage);
  db.prepare('UPDATE mission_sessions SET boss_integrity = ?, status = CASE WHEN ? = 0 THEN ? ELSE status END, completed_at = CASE WHEN ? = 0 THEN CURRENT_TIMESTAMP ELSE completed_at END WHERE id = ?')
    .run(boss, boss, 'COMPLETE', boss, sessionId);
  if (boss === 0) db.prepare('UPDATE users SET xp = xp + 250 WHERE id IN (SELECT user_id FROM mission_players WHERE session_id = ?)').run(sessionId);
  return db.prepare('SELECT * FROM mission_sessions WHERE id = ?').get(sessionId);
}
