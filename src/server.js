import Fastify from 'fastify';
import cookie from '@fastify/cookie';
import fastifyStatic from '@fastify/static';
import jwt from 'jsonwebtoken';
import { WebSocketServer } from 'ws';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadConfig } from './config.js';
import { openDatabase, createUser, verifyUser, recordEvent } from './db.js';
import { claimCharacter, enterMission, suitUp, usePower } from './game.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export function buildServer(config = loadConfig()) {
  const db = openDatabase(config.dbPath);
  const app = Fastify({ logger: true });
  app.register(cookie);
  app.register(fastifyStatic, { root: path.join(__dirname, '..', 'public') });

  const sign = (user) => jwt.sign(user, config.jwtSecret, { expiresIn: '8h' });
  const auth = async (request) => {
    const header = request.headers.authorization;
    const token = header?.startsWith('Bearer ') ? header.slice(7) : request.cookies.token;
    if (!token) { const error = new Error('Login required.'); error.statusCode = 401; throw error; }
    return jwt.verify(token, config.jwtSecret);
  };
  const dzj = async (request) => {
    const user = await auth(request);
    if (user.role !== 'DZJ') { const error = new Error('DZJ clearance required.'); error.statusCode = 403; throw error; }
    return user;
  };
  const broadcast = (message) => {
    const data = JSON.stringify(message);
    for (const client of wss.clients) if (client.readyState === 1) client.send(data);
  };
  const event = (type, user, sessionId, payload) => {
    const id = recordEvent(db, type, user?.id, sessionId, payload);
    broadcast({ id, type, actor: user?.callsign, missionSessionId: sessionId, payload, at: new Date().toISOString() });
  };

  app.post('/api/auth/register', async (request, reply) => {
    const { callsign, password, dzjInviteCode } = request.body || {};
    if (!callsign || !password) return reply.code(400).send({ error: 'callsign and password are required.' });
    const role = dzjInviteCode && dzjInviteCode === config.dzjInviteCode ? 'DZJ' : 'HERO';
    const user = createUser(db, callsign, password, role);
    event('USER_REGISTERED', user, null, { callsign: user.callsign, role: user.role });
    return { user, token: sign(user) };
  });

  app.post('/api/auth/login', async (request, reply) => {
    const user = verifyUser(db, request.body?.callsign, request.body?.password);
    if (!user) return reply.code(401).send({ error: 'Invalid callsign or password.' });
    event('USER_LOGIN', user, null, { callsign: user.callsign });
    return { user, token: sign(user) };
  });

  app.get('/api/me', async (request) => ({ user: await auth(request) }));
  app.get('/api/characters', async () => db.prepare('SELECT c.*, u.callsign AS claimed_by_callsign FROM characters c LEFT JOIN users u ON u.id = c.claimed_by').all());
  app.post('/api/characters/:id/claim', async (request) => {
    const user = await auth(request);
    const character = claimCharacter(db, user.id, request.params.id);
    event('CHARACTER_CLAIMED', user, null, { characterId: character.id, characterName: character.name });
    return { character };
  });
  app.get('/api/missions', async () => db.prepare('SELECT * FROM missions').all());
  app.post('/api/missions/:id/join', async (request) => {
    const user = await auth(request);
    const session = enterMission(db, user.id, request.params.id);
    event('MISSION_JOINED', user, session.id, { missionId: request.params.id });
    return { session };
  });
  app.post('/api/missions/:sessionId/suit-up', async (request) => {
    const user = await auth(request);
    const player = suitUp(db, user.id, Number(request.params.sessionId));
    event('SUIT_TAKEOVER', user, Number(request.params.sessionId), { energy: player.energy });
    return { player };
  });
  app.post('/api/missions/:sessionId/powers', async (request) => {
    const user = await auth(request);
    const session = usePower(db, user.id, Number(request.params.sessionId), request.body?.power || 'pulse');
    event(session.status === 'COMPLETE' ? 'MISSION_COMPLETE' : 'POWER_USED', user, session.id, { power: request.body?.power || 'pulse', bossIntegrity: session.boss_integrity });
    return { session };
  });
  app.get('/api/dzj/control', async (request) => {
    await dzj(request);
    return {
      users: db.prepare('SELECT id, callsign, role, xp, created_at FROM users').all(),
      characters: db.prepare('SELECT * FROM characters').all(),
      missions: db.prepare('SELECT * FROM missions').all(),
      sessions: db.prepare('SELECT * FROM mission_sessions').all(),
      auditLog: db.prepare('SELECT * FROM events ORDER BY id DESC LIMIT 100').all(),
    };
  });

  const wss = new WebSocketServer({ noServer: true });
  app.server.on('upgrade', (request, socket, head) => {
    wss.handleUpgrade(request, socket, head, (ws) => {
      ws.send(JSON.stringify({ type: 'DTS_REALTIME_LINK_ESTABLISHED' }));
      wss.emit('connection', ws, request);
    });
  });
  app.decorate('db', db);
  return app;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const config = loadConfig();
  const app = buildServer(config);
  app.listen({ host: config.host, port: config.port });
}
