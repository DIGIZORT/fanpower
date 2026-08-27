import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { openDatabase, createUser } from '../src/db.js';
import { claimCharacter, enterMission, suitUp, usePower } from '../src/game.js';

function db() {
  return openDatabase(path.join(mkdtempSync(path.join(tmpdir(), 'fanpower-')), 'test.sqlite'));
}

test('connected game flow claims a character, suits up, defeats boss, and awards XP', () => {
  const store = db();
  const user = createUser(store, 'RIFT', 'secure-password', 'HERO');
  const character = claimCharacter(store, user.id, 'aegis-prime');
  assert.equal(character.claimed_by, user.id);

  const session = enterMission(store, user.id, 'blackout-spire');
  const player = suitUp(store, user.id, session.id);
  assert.equal(player.suit_active, 1);

  usePower(store, user.id, session.id, 'ultimate');
  usePower(store, user.id, session.id, 'ultimate');
  const complete = usePower(store, user.id, session.id, 'ultimate');
  assert.equal(complete.status, 'COMPLETE');
  assert.equal(complete.boss_integrity, 0);
  assert.equal(store.prepare('SELECT xp FROM users WHERE id = ?').get(user.id).xp, 250);
});

test('mission access requires real claimed ownership in the database', () => {
  const store = db();
  const user = createUser(store, 'NO-SUIT', 'secure-password', 'HERO');
  assert.throws(() => enterMission(store, user.id, 'blackout-spire'), /Claim a character/);
});
