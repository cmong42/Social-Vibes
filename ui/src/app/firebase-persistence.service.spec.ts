import { afterEach, describe, expect, it, vi } from 'vitest';
import { FirebasePersistenceService } from './firebase-persistence.service';

const DATABASE_URL = 'https://social-vibes-5baa3-default-rtdb.firebaseio.com/';

describe('FirebasePersistenceService', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('loads chat turns in chronological order and appends a new turn', async () => {
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(new Response(null, { status: 200 }));
    fetchSpy.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          '-Oa2': {
            userMessage: 'Second',
            assistantMessage: 'Reply two',
            createdAt: '2026-01-02T00:00:00.000Z',
          },
          '-Oa1': {
            userMessage: 'First',
            assistantMessage: 'Reply one',
            createdAt: '2026-01-01T00:00:00.000Z',
          },
        }),
        { status: 200 },
      ),
    );
    const persistence = new FirebasePersistenceService();

    await expect(persistence.loadChatTurns('sunny')).resolves.toEqual([
      {
        userMessage: 'First',
        assistantMessage: 'Reply one',
        createdAt: '2026-01-01T00:00:00.000Z',
      },
      {
        userMessage: 'Second',
        assistantMessage: 'Reply two',
        createdAt: '2026-01-02T00:00:00.000Z',
      },
    ]);
    expect(fetchSpy).toHaveBeenCalledWith(`${DATABASE_URL}chat_history/sunny.json`);

    await persistence.saveChatTurn('sunny', {
      userMessage: 'Third',
      assistantMessage: 'Reply three',
      createdAt: '2026-01-03T00:00:00.000Z',
    });
    expect(fetchSpy).toHaveBeenLastCalledWith(`${DATABASE_URL}chat_history/sunny.json`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        userMessage: 'Third',
        assistantMessage: 'Reply three',
        createdAt: '2026-01-03T00:00:00.000Z',
      }),
    });
  });

  it('loads recent bulletin posts newest first and appends new posts', async () => {
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(new Response(null, { status: 200 }));
    fetchSpy.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          '-Oa1': {
            personality: 'sunny',
            text: 'Older post',
            createdAt: '2026-01-01T00:00:00.000Z',
            reactions: { '❤️': 2 },
            comments: ['A comment from before profiles'],
          },
          '-Oa2': {
            personality: 'billie',
            text: 'Newer post',
            createdAt: '2026-01-02T00:00:00.000Z',
            reactions: {
              user1: { name: 'Avery', counts: { '❤️': 2 } },
              user2: { name: 'Casey', counts: { '👍': 5 } },
            },
            comments: {
              '-comment1': {
                userId: 'user1',
                name: 'Avery',
                text: 'A comment',
                createdAt: '2026-01-03T00:00:00.000Z',
              },
            },
          },
        }),
        { status: 200 },
      ),
    );
    const persistence = new FirebasePersistenceService();

    await expect(persistence.loadBulletinPosts(100)).resolves.toEqual([
      {
        id: '-Oa2',
        personality: 'billie',
        text: 'Newer post',
        createdAt: '2026-01-02T00:00:00.000Z',
        reactions: {
          user1: { name: 'Avery', counts: { '❤️': 2 } },
          user2: { name: 'Casey', counts: { '👍': 5 } },
        },
        comments: [
          {
            userId: 'user1',
            name: 'Avery',
            text: 'A comment',
            createdAt: '2026-01-03T00:00:00.000Z',
          },
        ],
      },
      {
        id: '-Oa1',
        personality: 'sunny',
        text: 'Older post',
        createdAt: '2026-01-01T00:00:00.000Z',
        reactions: { community: { name: 'Community', counts: { '❤️': 2 } } },
        comments: [
          {
            userId: 'community',
            name: 'Community',
            text: 'A comment from before profiles',
            createdAt: '',
          },
        ],
      },
    ]);
    expect(fetchSpy).toHaveBeenCalledWith(
      `${DATABASE_URL}bulletin_board/posts.json?orderBy=%22%24key%22&limitToLast=100`,
    );

    fetchSpy.mockResolvedValueOnce(new Response(JSON.stringify({ name: '-Oa3' }), { status: 200 }));
    await expect(
      persistence.saveBulletinPost({
        personality: 'sunny',
        text: 'Fresh post',
        createdAt: '2026-01-03T00:00:00.000Z',
        reactions: {},
        comments: [],
      }),
    ).resolves.toBe('-Oa3');
    expect(fetchSpy).toHaveBeenLastCalledWith(`${DATABASE_URL}bulletin_board/posts.json`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        personality: 'sunny',
        text: 'Fresh post',
        createdAt: '2026-01-03T00:00:00.000Z',
        reactions: {},
        comments: [],
      }),
    });
  });

  it('saves user-attributed reactions and comments under a bulletin post', async () => {
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(new Response(null, { status: 200 }));
    const persistence = new FirebasePersistenceService();
    const reaction = {
      name: 'Avery',
      counts: { '❤️': 2 },
    };
    const comment = {
      userId: 'user1',
      name: 'Avery',
      text: 'A comment',
      createdAt: '2026-01-03T00:00:00.000Z',
    };

    await persistence.saveBulletinReaction('-Oa2', 'user1', reaction);
    await persistence.saveBulletinComment('-Oa2', comment);

    expect(fetchSpy).toHaveBeenNthCalledWith(
      1,
      `${DATABASE_URL}bulletin_board/posts/-Oa2/reactions/user1.json`,
      {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(reaction),
      },
    );
    expect(fetchSpy).toHaveBeenNthCalledWith(
      2,
      `${DATABASE_URL}bulletin_board/posts/-Oa2/comments.json`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(comment),
      },
    );
  });

  it('loads and saves user profiles in Firebase', async () => {
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            id: 'user1',
            name: 'Avery',
            description: 'Enjoys hiking.',
            photo: null,
            initials: 'A',
          }),
          { status: 200 },
        ),
      )
      .mockResolvedValueOnce(new Response(null, { status: 200 }));
    const persistence = new FirebasePersistenceService();
    const profile = {
      id: 'user1',
      name: 'Avery',
      description: 'Enjoys hiking.',
      photo: null,
      initials: 'A',
    };

    await expect(persistence.loadUserProfile('user1')).resolves.toEqual(profile);
    await persistence.saveUserProfile(profile);

    expect(fetchSpy).toHaveBeenNthCalledWith(1, `${DATABASE_URL}users/user1.json`);
    expect(fetchSpy).toHaveBeenNthCalledWith(2, `${DATABASE_URL}users/user1.json`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(profile),
    });
  });

  it('loads a user profile when Firebase omits its null photo field', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          id: 'user1',
          name: 'Avery',
          description: 'Enjoys hiking.',
          initials: 'A',
        }),
        { status: 200 },
      ),
    );
    const persistence = new FirebasePersistenceService();

    await expect(persistence.loadUserProfile('user1')).resolves.toEqual({
      id: 'user1',
      name: 'Avery',
      description: 'Enjoys hiking.',
      photo: null,
      initials: 'A',
    });
  });
});
