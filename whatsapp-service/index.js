// index.js — serviço multi-sessão WhatsApp (Baileys) para LaranjaPay
const express = require('express');
const fs = require('fs');
const path = require('path');
const QRCode = require('qrcode');
const {
  startSession,
  destroySession,
  getSession,
  listPersistedSessions,
  listSessionStatuses,
  AUTH_ROOT,
} = require('./sessions');

const PORT = process.env.PORT || 3000;
const API_KEY = process.env.API_KEY;
const DEFAULT_SESSION = 'platform';

// Migração one-shot: pasta antiga single-session `auth_info/` -> `auth_sessions/platform/`
function migrateLegacyAuthFolder() {
  const legacyDir = path.resolve('./auth_info');
  const newDir = path.join(AUTH_ROOT, DEFAULT_SESSION);
  if (fs.existsSync(legacyDir) && !fs.existsSync(newDir)) {
    fs.mkdirSync(AUTH_ROOT, { recursive: true });
    fs.renameSync(legacyDir, newDir);
    console.log(`[migration] auth_info/ -> ${newDir}`);
  }
}

// Fix do 9º dígito: usa onWhatsApp() do socket pra resolver o JID correto,
// tentando o número como veio e, se necessário, variações com/sem o 9.
async function resolveJid(sock, phoneRaw) {
  const digits = String(phoneRaw).replace(/\D/g, '');
  const candidates = new Set([digits]);

  // Número BR com DDI 55: tenta variação com/sem o 9º dígito extra.
  if (digits.startsWith('55') && (digits.length === 12 || digits.length === 13)) {
    const ddd = digits.slice(2, 4);
    const rest = digits.slice(4);
    if (digits.length === 13 && rest.startsWith('9')) {
      // tem o 9 extra -> tenta também sem ele
      candidates.add(`55${ddd}${rest.slice(1)}`);
    } else if (digits.length === 12) {
      // não tem o 9 -> tenta também com ele
      candidates.add(`55${ddd}9${rest}`);
    }
  }

  for (const candidate of candidates) {
    try {
      const [result] = await sock.onWhatsApp(candidate);
      if (result?.exists) return result.jid;
    } catch (err) {
      // segue tentando o próximo candidato
    }
  }

  // fallback: assume o número original formatado como JID
  return `${digits}@s.whatsapp.net`;
}

function requireApiKey(req, res, next) {
  if (!API_KEY) return next(); // sem API_KEY configurada, não exige (dev local)
  const key = req.header('x-api-key');
  if (key !== API_KEY) return res.status(401).json({ error: 'unauthorized' });
  next();
}

const app = express();
app.use(express.json());

app.get('/health', (req, res) => {
  res.json({ ok: true, sessions: listSessionStatuses() });
});

app.post('/sessions', requireApiKey, async (req, res) => {
  const { sessionId } = req.body || {};
  if (!sessionId) return res.status(400).json({ error: 'sessionId is required' });
  try {
    if (!getSession(sessionId)) await startSession(sessionId);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/sessions/:sessionId/status', requireApiKey, (req, res) => {
  const entry = getSession(req.params.sessionId);
  if (!entry) return res.json({ status: 'not_found' });
  res.json({ status: entry.status });
});

app.get('/sessions/:sessionId/qr', requireApiKey, async (req, res) => {
  const entry = getSession(req.params.sessionId);
  if (!entry || !entry.latestQr) return res.status(404).json({ error: 'no qr pending' });
  try {
    const buffer = await QRCode.toBuffer(entry.latestQr, { type: 'png' });
    res.setHeader('Content-Type', 'image/png');
    res.send(buffer);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/sessions/:sessionId', requireApiKey, async (req, res) => {
  try {
    await destroySession(req.params.sessionId);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// sendMessage() só confirma o relay pro servidor WhatsApp, não a entrega — erro 463
// (conta restrita, sem tctoken pro contato) chega depois via ack e nunca rejeita essa
// promise (ver sessions.js). Espera um pouco pelo ack antes de responder, pra não
// devolver "ok" numa mensagem que na prática ficou barrada.
const ACK_WAIT_MS = 4000;
function waitForAck(entry, messageId) {
  return new Promise((resolve) => {
    const onAck = (info) => { clearTimeout(timer); resolve(info); };
    const timer = setTimeout(() => { entry.events.off(`ack:${messageId}`, onAck); resolve(null); }, ACK_WAIT_MS);
    entry.events.once(`ack:${messageId}`, onAck);
  });
}

app.post('/send', requireApiKey, async (req, res) => {
  const { sessionId = DEFAULT_SESSION, phone, message, imageUrl, caption } = req.body || {};
  if (!phone) return res.status(400).json({ error: 'phone is required' });

  const entry = getSession(sessionId);
  if (!entry || entry.status !== 'connected') {
    return res.status(409).json({ error: `session "${sessionId}" not connected` });
  }

  try {
    const jid = await resolveJid(entry.sock, phone);
    const sent = imageUrl
      ? await entry.sock.sendMessage(jid, { image: { url: imageUrl }, caption: caption || message || '' })
      : await entry.sock.sendMessage(jid, { text: message || '' });

    const ack = sent?.key?.id ? await waitForAck(entry, sent.key.id) : null;
    if (ack?.restricted) {
      return res.json({ ok: true, restricted: true, error: 'account_restricted' });
    }
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Agenda callbacks HTTP com delay individual (setTimeout em processo de vida
// longa) — usado pela ferramenta de teste de notificações do admin do
// LaranjaPay (`/admin/notificacoes-teste`) pra contornar o timeout de 300s
// das funções serverless da Vercel e a cota diária do QStash free tier.
// Best-effort: se este processo reiniciar no meio, os callbacks pendentes se
// perdem (aceitável — é só uma ferramenta de teste, não fluxo de produção).
app.post('/agendar-notificacoes', requireApiKey, (req, res) => {
  const { destino, secret, itens } = req.body || {};
  if (!destino || !secret || !Array.isArray(itens) || itens.length === 0) {
    return res.status(400).json({ error: 'destino, secret e itens (array não vazio) são obrigatórios' });
  }

  for (const item of itens) {
    const { delaySegundos, userId, canal, title, body } = item || {};
    if (typeof delaySegundos !== 'number' || !userId || !title || !body) continue;
    setTimeout(() => {
      fetch(destino, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${secret}` },
        body: JSON.stringify({ userId, canal, title, body }),
      }).catch((err) => {
        console.error('[agendar-notificacoes] callback falhou:', err.message);
      });
    }, Math.max(0, delaySegundos) * 1000);
  }

  res.json({ ok: true, agendadas: itens.length });
});

async function boot() {
  migrateLegacyAuthFolder();

  const persisted = listPersistedSessions();
  const toStart = persisted.includes(DEFAULT_SESSION) ? persisted : [...persisted, DEFAULT_SESSION];
  for (const sessionId of toStart) {
    try {
      await startSession(sessionId);
    } catch (err) {
      console.error(`[boot] falha ao iniciar sessão "${sessionId}":`, err.message);
    }
  }

  app.listen(PORT, () => console.log(`whatsapp-service ouvindo na porta ${PORT}`));
}

boot();

module.exports = app;
