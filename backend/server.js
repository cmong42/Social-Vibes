import express from 'express';
import bodyParser from 'body-parser';
import fetch from 'node-fetch';
import http from 'node:http';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { createDatabase } from './database.js';

const PORT = process.env.PORT || 3000;
const OLLAMA_BASE_URL = 'http://127.0.0.1:11434';
const OLLAMA_URL = `${OLLAMA_BASE_URL}/api/chat`;
const OLLAMA_MODEL = process.env.OLLAMA_MODEL || 'gpt-oss:20b';
const FORWARDED_CLIENT_IP = '100.112.113.39';

const stripHopByHopHeaders = (headers) => {
  const forwardedHeaders = { ...headers };
  const connectionHeader = forwardedHeaders.connection;
  if (typeof connectionHeader === 'string') {
    connectionHeader.split(',').forEach((header) => {
      delete forwardedHeaders[header.trim().toLowerCase()];
    });
  }
  [
    'connection',
    'keep-alive',
    'proxy-authenticate',
    'proxy-authorization',
    'te',
    'trailer',
    'transfer-encoding',
    'upgrade',
    'host'
  ].forEach((header) => delete forwardedHeaders[header]);
  return forwardedHeaders;
};

const isRecord = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const isString = (value) => typeof value === 'string';

export function createApp({
  db = createDatabase(fileURLToPath(new URL('./social-vibes.sqlite', import.meta.url))),
  fetchImpl = fetch,
} = {}) {
  const app = express();
  app.locals.db = db;

  app.use('/chat', (req, res, next) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    if (req.method === 'OPTIONS') return res.sendStatus(204);
    next();
  });
  app.use('/api', (req, res, next) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    if (req.method === 'OPTIONS') return res.sendStatus(204);
    next();
  });
  app.use(bodyParser.json());

  app.get('/', (_, res) => res.send('Social Vibes Backend is running'));

  app.get('/api/chat-history/:profileName', (req, res) => {
    const turns = db.prepare(`
      SELECT user_message AS userMessage, assistant_message AS assistantMessage, created_at AS createdAt
      FROM chat_turns WHERE profile_name = ? ORDER BY created_at, id
    `).all(req.params.profileName);
    res.json(turns);
  });

  app.post('/api/chat-history/:profileName', (req, res) => {
    const { userMessage, assistantMessage, createdAt } = req.body ?? {};
    if (!isString(userMessage) || !isString(assistantMessage) || !isValidDate(createdAt)) {
      return res.status(400).json({ error: 'A valid chat turn is required.' });
    }
    db.prepare(`
      INSERT INTO chat_turns (profile_name, user_message, assistant_message, created_at)
      VALUES (?, ?, ?, ?)
    `).run(req.params.profileName, userMessage, assistantMessage, createdAt);
    res.sendStatus(201);
  });

  app.get('/api/bulletin/posts', (req, res) => {
    const limit = Math.min(500, Math.max(1, Number.parseInt(req.query.limit, 10) || 100));
    const posts = db.prepare(`
      SELECT id, personality, text, created_at AS createdAt
      FROM bulletin_posts ORDER BY created_at DESC, id DESC LIMIT ?
    `).all(limit).map((post) => ({
      ...post,
      reactions: Object.fromEntries(db.prepare(`
        SELECT user_id AS userId, name, counts
        FROM bulletin_reactions WHERE post_id = ?
      `).all(post.id).map(({ userId, name, counts }) => [userId, { name, counts: JSON.parse(counts) }])),
      comments: db.prepare(`
        SELECT user_id AS userId, name, text, created_at AS createdAt
        FROM bulletin_comments WHERE post_id = ? ORDER BY id
      `).all(post.id),
    }));
    res.json(posts);
  });

  app.post('/api/bulletin/posts', (req, res) => {
    const { personality, text, createdAt } = req.body ?? {};
    if (!isString(personality) || !isString(text) || !isValidDate(createdAt)) {
      return res.status(400).json({ error: 'A valid bulletin post is required.' });
    }
    const id = randomUUID();
    db.prepare(`
      INSERT INTO bulletin_posts (id, personality, text, created_at) VALUES (?, ?, ?, ?)
    `).run(id, personality, text, createdAt);
    res.status(201).json({ id });
  });

  app.put('/api/bulletin/posts/:postId/reactions/:userId', (req, res) => {
    const { name, counts } = req.body ?? {};
    if (!isString(name) || !isValidCounts(counts)) {
      return res.status(400).json({ error: 'A valid bulletin reaction is required.' });
    }
    const post = db.prepare('SELECT id FROM bulletin_posts WHERE id = ?').get(req.params.postId);
    if (!post) return res.status(404).json({ error: 'Bulletin post not found.' });
    db.prepare(`
      INSERT INTO bulletin_reactions (post_id, user_id, name, counts) VALUES (?, ?, ?, ?)
      ON CONFLICT(post_id, user_id) DO UPDATE SET name = excluded.name, counts = excluded.counts
    `).run(req.params.postId, req.params.userId, name, JSON.stringify(counts));
    res.sendStatus(204);
  });

  app.post('/api/bulletin/posts/:postId/comments', (req, res) => {
    const { userId, name, text, createdAt } = req.body ?? {};
    if (!isString(userId) || !isString(name) || !isString(text) || !isValidDate(createdAt)) {
      return res.status(400).json({ error: 'A valid bulletin comment is required.' });
    }
    const post = db.prepare('SELECT id FROM bulletin_posts WHERE id = ?').get(req.params.postId);
    if (!post) return res.status(404).json({ error: 'Bulletin post not found.' });
    db.prepare(`
      INSERT INTO bulletin_comments (post_id, user_id, name, text, created_at) VALUES (?, ?, ?, ?, ?)
    `).run(req.params.postId, userId, name, text, createdAt);
    res.sendStatus(201);
  });

  app.get('/api/users/:userId', (req, res) => {
    const profile = db.prepare(`
      SELECT id, name, description, photo, initials FROM user_profiles WHERE id = ?
    `).get(req.params.userId);
    res.json(profile ?? null);
  });

  app.put('/api/users/:userId', (req, res) => {
    const { id, name, description, photo, initials } = req.body ?? {};
    if (
      id !== req.params.userId || !isString(name) || !isString(description) ||
      !(photo === null || isString(photo)) || !isString(initials)
    ) {
      return res.status(400).json({ error: 'A valid user profile is required.' });
    }
    db.prepare(`
      INSERT INTO user_profiles (id, name, description, photo, initials) VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        name = excluded.name, description = excluded.description,
        photo = excluded.photo, initials = excluded.initials
    `).run(id, name, description, photo, initials);
    res.sendStatus(204);
  });

  app.post('/chat', async (req, res) => {
    const request = req.body ?? {};
    const hasPrompt = Object.hasOwn(request, 'prompt');
    const content = hasPrompt ? request.prompt : request.message;
    if (!isString(content) || !content.trim()) {
      return res.status(400).json({ error: 'A non-empty message or prompt is required.' });
    }
    try {
      const response = await fetchImpl(OLLAMA_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: OLLAMA_MODEL,
          stream: false,
          messages: hasPrompt
            ? [{ role: 'user', content }]
            : [
                {
                  role: 'system',
                  content: 'You are a kind and uplifting best friend to the user. Reply with positive words and encouragement, however, avoid being cheesy or disingenuous.'
                },
              { role: 'user', content },
            ],
        })
      });
      if (!response.ok) {
        throw new Error(`Ollama returned HTTP ${response.status}: ${await response.text()}`);
      }
      const data = await response.json();
      if (typeof data.message?.content !== 'string') {
        throw new Error('Ollama returned an invalid chat response');
      }
      res.json({ reply: data.message.content });
    } catch (err) {
      console.error('Error during chat:', err);
      res.status(502).json({ error: 'Failed to get a response from Ollama' });
    }
  });

  app.use((req, res, next) => {
    const clientIp = req.socket.remoteAddress?.replace(/^::ffff:/i, '');
    if (clientIp !== FORWARDED_CLIENT_IP || req.path === '/chat' || req.path.startsWith('/api/')) {
      return next();
    }

    const target = new URL(req.originalUrl, OLLAMA_BASE_URL);
    const proxyReq = http.request(target, {
      method: req.method,
      headers: stripHopByHopHeaders(req.headers)
    }, (proxyRes) => {
      res.writeHead(proxyRes.statusCode || 502, stripHopByHopHeaders(proxyRes.headers));
      proxyRes.pipe(res);
    });

    proxyReq.on('error', (err) => {
      console.error('Error forwarding request:', err);
      if (!res.headersSent) res.status(502).json({ error: 'Failed to forward request' });
      else res.destroy(err);
    });
    req.on('aborted', () => proxyReq.destroy());
    res.on('close', () => {
      if (!res.writableEnded) proxyReq.destroy();
    });
    req.pipe(proxyReq);
  });

  return app;
}

function isValidDate(value) {
  return isString(value) && Number.isFinite(Date.parse(value));
}

function isValidCounts(value) {
  return isRecord(value) && Object.values(value).every(
    (count) => Number.isSafeInteger(count) && count > 0,
  );
}

const isMainModule = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isMainModule) {
  createApp().listen(PORT, () => console.log(`Social Vibes backend listening on port ${PORT}`));
}
