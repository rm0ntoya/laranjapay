// sessions.js — mapa sessionId -> { sock, status, latestQr }
const { default: makeWASocket, useMultiFileAuthState, DisconnectReason } = require('baileys');
const pino = require('pino');
const fs = require('fs');
const path = require('path');

const AUTH_ROOT = process.env.AUTH_ROOT || './auth_sessions';
const sessions = new Map();
const logger = pino({ level: 'warn' });

async function startSession(sessionId) {
  // Registra um placeholder síncrono ANTES de qualquer `await`, pra que
  // chamadas concorrentes com o mesmo sessionId vejam a sessão já "em
  // criação" (via getSession) e não disparem outro startSession, evitando
  // dois sockets Baileys apontando pra mesma pasta de credenciais.
  let entry = sessions.get(sessionId);
  if (!entry) {
    entry = { sock: null, status: 'starting', latestQr: null };
    sessions.set(sessionId, entry);
  }

  const dir = path.join(AUTH_ROOT, sessionId);
  fs.mkdirSync(dir, { recursive: true });
  const { state, saveCreds } = await useMultiFileAuthState(dir);
  const sock = makeWASocket({ auth: state, logger, printQRInTerminal: false });
  entry.sock = sock;
  entry.status = 'connecting';
  sock.ev.on('creds.update', saveCreds);
  sock.ev.on('connection.update', (u) => {
    if (u.qr) { entry.latestQr = u.qr; entry.status = 'qr_pending'; }
    if (u.connection === 'open') { entry.latestQr = null; entry.status = 'connected'; }
    if (u.connection === 'close') {
      entry.status = 'disconnected';
      const code = u.lastDisconnect?.error?.output?.statusCode;
      if (code !== DisconnectReason.loggedOut) setTimeout(() => startSession(sessionId), 3000);
      else sessions.delete(sessionId); // deslogado: exige re-parear
    }
  });
  return entry;
}

async function destroySession(sessionId) {
  const entry = sessions.get(sessionId);
  if (entry) { try { await entry.sock.logout(); } catch {} sessions.delete(sessionId); }
  fs.rmSync(path.join(AUTH_ROOT, sessionId), { recursive: true, force: true });
}

function getSession(sessionId) { return sessions.get(sessionId) ?? null; }
function listPersistedSessions() {
  if (!fs.existsSync(AUTH_ROOT)) return [];
  return fs.readdirSync(AUTH_ROOT).filter((d) => fs.existsSync(path.join(AUTH_ROOT, d, 'creds.json')));
}
function listSessionStatuses() {
  const out = {};
  for (const [id, entry] of sessions) out[id] = entry.status;
  return out;
}
module.exports = { startSession, destroySession, getSession, listPersistedSessions, listSessionStatuses, AUTH_ROOT };
