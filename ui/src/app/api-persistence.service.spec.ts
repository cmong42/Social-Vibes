import { afterEach, describe, expect, it, vi } from 'vitest';
import { Capacitor } from '@capacitor/core';
import { ApiPersistenceService } from './api-persistence.service';

const API_URL = 'http://localhost:3000/api';

describe('ApiPersistenceService', () => {
  afterEach(() => vi.restoreAllMocks());

  it('loads and appends chat turns using the shared backend API', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(new Response(JSON.stringify([
        {
          userMessage: 'Hello',
          assistantMessage: 'Hi!',
          createdAt: '2026-01-01T00:00:00.000Z',
        },
      ]), { status: 200 }))
      .mockResolvedValueOnce(new Response(null, { status: 201 }));
    const service = new ApiPersistenceService();
    const turn = {
      userMessage: 'One/two',
      assistantMessage: 'Reply',
      createdAt: '2026-01-02T00:00:00.000Z',
    };

    await expect(service.loadChatTurns('sunny')).resolves.toEqual([{
      userMessage: 'Hello',
      assistantMessage: 'Hi!',
      createdAt: '2026-01-01T00:00:00.000Z',
    }]);
    await service.saveChatTurn('one/two', turn);

    expect(fetchSpy).toHaveBeenNthCalledWith(1, `${API_URL}/chat-history/sunny`);
    expect(fetchSpy).toHaveBeenNthCalledWith(2, `${API_URL}/chat-history/one%2Ftwo`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(turn),
    });
  });

  it('uses the backend host instead of WebView localhost on native platforms', async () => {
    vi.spyOn(Capacitor, 'getPlatform').mockReturnValue('android');
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify([]), { status: 200 }),
    );

    await new ApiPersistenceService().loadChatTurns('sunny');

    expect(fetchSpy).toHaveBeenCalledWith(
      'http://100.112.113.39:3000/api/chat-history/sunny',
    );
  });

  it('loads bulletin activity, creates a post, and saves reactions and comments', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(new Response(JSON.stringify([{
        id: 'post-1',
        personality: 'sunny',
        text: 'Hello board',
        createdAt: '2026-01-01T00:00:00.000Z',
        reactions: { user1: { name: 'Avery', counts: { '❤️': 1 } } },
        comments: [{
          userId: 'user1',
          name: 'Avery',
          text: 'Nice!',
          createdAt: '2026-01-02T00:00:00.000Z',
        }],
      }]), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ id: 'post-2' }), {
        status: 201,
        headers: { 'Content-Type': 'application/json' },
      }))
      .mockResolvedValue(new Response(null, { status: 204 }));
    const service = new ApiPersistenceService();

    await expect(service.loadBulletinPosts(25)).resolves.toMatchObject([{
      id: 'post-1',
      reactions: { user1: { counts: { '❤️': 1 } } },
      comments: [{ text: 'Nice!' }],
    }]);
    const post = {
      personality: 'sunny',
      text: 'A fresh post',
      createdAt: '2026-01-03T00:00:00.000Z',
      reactions: {},
      comments: [],
    };
    await expect(service.saveBulletinPost(post)).resolves.toBe('post-2');
    await service.saveBulletinReaction('post-1', 'user/1', {
      name: 'Avery',
      counts: { '❤️': 2 },
    });
    await service.saveBulletinComment('post-1', {
      userId: 'user1',
      name: 'Avery',
      text: 'Another comment',
      createdAt: '2026-01-04T00:00:00.000Z',
    });

    expect(fetchSpy).toHaveBeenNthCalledWith(1, `${API_URL}/bulletin/posts?limit=25`);
    expect(fetchSpy.mock.calls.slice(1).map(([url]) => url)).toEqual([
      `${API_URL}/bulletin/posts`,
      `${API_URL}/bulletin/posts/post-1/reactions/user%2F1`,
      `${API_URL}/bulletin/posts/post-1/comments`,
    ]);
  });

  it('loads a missing profile as null and saves profiles through the backend', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(new Response('null', { status: 200 }))
      .mockResolvedValueOnce(new Response(null, { status: 204 }));
    const service = new ApiPersistenceService();
    const profile = {
      id: 'user-1',
      name: 'Avery',
      description: 'Enjoys hiking.',
      photo: null,
      initials: 'A',
    };

    await expect(service.loadUserProfile('user-1')).resolves.toBeNull();
    await service.saveUserProfile(profile);

    expect(fetchSpy).toHaveBeenNthCalledWith(1, `${API_URL}/users/user-1`);
    expect(fetchSpy).toHaveBeenNthCalledWith(2, `${API_URL}/users/user-1`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(profile),
    });
  });
});
