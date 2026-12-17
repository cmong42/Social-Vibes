import { afterEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createDatabase } from './database.js';
import { createApp } from './server.js';

describe('SQLite persistence API', () => {
  let server;
  let db;
  let baseUrl;

  afterEach(async () => {
    if (server) await new Promise((resolve) => server.close(resolve));
    db?.close();
    server = undefined;
    db = undefined;
  });

  async function startServer(options = {}) {
    db = createDatabase(':memory:');
    server = createApp({ db, ...options }).listen(0);
    await new Promise((resolve) => server.once('listening', resolve));
    baseUrl = `http://127.0.0.1:${server.address().port}/api`;
  }

  it('starts empty and stores chat turns shared by API clients in chronological order', async () => {
    await startServer();
    const historyUrl = `${baseUrl}/chat-history/sunny`;
    assert.deepEqual(await (await fetch(historyUrl)).json(), []);

    const secondTurn = {
      userMessage: 'Second',
      assistantMessage: 'Reply two',
      createdAt: '2026-03-02T00:00:00.000Z',
    };
    const firstTurn = {
      userMessage: 'First',
      assistantMessage: 'Reply one',
      createdAt: '2026-03-01T00:00:00.000Z',
    };
    assert.equal((await fetch(historyUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(secondTurn),
    })).status, 201);
    assert.equal((await fetch(historyUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(firstTurn),
    })).status, 201);
    assert.deepEqual(await (await fetch(historyUrl)).json(), [firstTurn, secondTurn]);
    assert.deepEqual(await (await fetch(`${baseUrl}/chat-history/billie`)).json(), []);
  });

  it('forwards app prompts to Ollama without the legacy system prompt', async () => {
    const requests = [];
    await startServer({
      fetchImpl: async (url, options) => {
        requests.push({ url, options });
        return new Response(JSON.stringify({ message: { content: 'A helpful reply.' } }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      },
    });

    const response = await fetch(`http://127.0.0.1:${server.address().port}/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt: 'You are Sunny. Say hello.' }),
    });

    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { reply: 'A helpful reply.' });
    assert.equal(requests.length, 1);
    assert.equal(requests[0].url, 'http://127.0.0.1:11434/api/chat');
    assert.deepEqual(JSON.parse(requests[0].options.body).messages, [
      { role: 'user', content: 'You are Sunny. Say hello.' },
    ]);
  });

  it('persists bulletin posts, reaction updates, and comments in the shared database', async () => {
    await startServer();
    const postsUrl = `${baseUrl}/bulletin/posts`;
    const created = await fetch(postsUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        personality: 'sunny',
        text: 'A new post',
        createdAt: '2026-04-01T00:00:00.000Z',
        reactions: {},
        comments: [],
      }),
    });
    assert.equal(created.status, 201);
    const { id } = await created.json();

    const reactionUrl = `${postsUrl}/${id}/reactions/user-1`;
    for (const [emojiCount, name] of [[1, 'Avery'], [2, 'Avery Updated']]) {
      assert.equal((await fetch(reactionUrl, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, counts: { '❤️': emojiCount } }),
      })).status, 204);
    }
    const comment = {
      userId: 'user-1',
      name: 'Avery',
      text: 'Love this',
      createdAt: '2026-04-02T00:00:00.000Z',
    };
    assert.equal((await fetch(`${postsUrl}/${id}/comments`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(comment),
    })).status, 201);

    const [post] = await (await fetch(`${postsUrl}?limit=10`)).json();
    assert.equal(post.id, id);
    assert.deepEqual(post.reactions, {
      'user-1': { name: 'Avery Updated', counts: { '❤️': 2 } },
    });
    assert.deepEqual(post.comments, [comment]);
  });

  it('upserts user profiles and validates writes', async () => {
    await startServer();
    const profileUrl = `${baseUrl}/users/user-1`;
    assert.equal(await (await fetch(profileUrl)).json(), null);
    const profile = {
      id: 'user-1',
      name: 'Avery',
      description: 'Enjoys hiking.',
      photo: null,
      initials: 'A',
    };
    assert.equal((await fetch(profileUrl, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(profile),
    })).status, 204);
    assert.deepEqual(await (await fetch(profileUrl)).json(), profile);
    assert.equal((await fetch(`${baseUrl}/chat-history/sunny`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userMessage: 12 }),
    })).status, 400);
    assert.equal((await fetch(`${baseUrl}/bulletin/posts/missing/comments`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        userId: 'user-1',
        name: 'Avery',
        text: 'No target',
        createdAt: '2026-04-02T00:00:00.000Z',
      }),
    })).status, 404);
  });
});
