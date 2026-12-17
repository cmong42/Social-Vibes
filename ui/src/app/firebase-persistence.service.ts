import { Injectable } from '@angular/core';

export interface ChatTurn {
  userMessage: string;
  assistantMessage: string;
  createdAt: string;
}

export interface BulletinBoardEntry {
  id: string;
  personality: string;
  text: string;
  createdAt: string;
  reactions: BulletinReactions;
  comments: BulletinComment[];
}

export interface BulletinReaction {
  name: string;
  counts: Record<string, number>;
}

export type BulletinReactions = Record<string, BulletinReaction>;

export interface BulletinComment {
  userId: string;
  name: string;
  text: string;
  createdAt: string;
}

export interface UserProfile {
  id: string;
  name: string;
  description: string;
  photo: string | null;
  initials: string;
}

const DATABASE_URL = 'https://social-vibes-5baa3-default-rtdb.firebaseio.com/';

@Injectable({ providedIn: 'root' })
export class FirebasePersistenceService {
  async loadChatTurns(profileName: string): Promise<ChatTurn[]> {
    const url = `${DATABASE_URL}chat_history/${encodeFirebaseKey(profileName)}.json`;
    const data = await this.readJson(url, 'chat history');
    return parseCollection(data, parseChatTurn);
  }

  async saveChatTurn(profileName: string, turn: ChatTurn): Promise<void> {
    const url = `${DATABASE_URL}chat_history/${encodeFirebaseKey(profileName)}.json`;
    await this.appendJson(url, turn, 'chat history');
  }

  async loadBulletinPosts(limit: number): Promise<BulletinBoardEntry[]> {
    const query = new URLSearchParams({
      orderBy: '"$key"',
      limitToLast: String(limit),
    });
    const url = `${DATABASE_URL}bulletin_board/posts.json?${query}`;
    const data = await this.readJson(url, 'bulletin posts');
    return parseKeyedCollection(data, parseBulletinPost)
      .map(({ id, value }) => ({ id, ...value }))
      .reverse();
  }

  async saveBulletinPost(post: Omit<BulletinBoardEntry, 'id'>): Promise<string> {
    const response = await fetch(`${DATABASE_URL}bulletin_board/posts.json`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(post),
    });
    if (!response.ok) {
      throw new Error(`Firebase returned HTTP ${response.status} while saving bulletin post.`);
    }

    const result: unknown = await response.json();
    if (!isRecord(result) || typeof result['name'] !== 'string' || !result['name']) {
      throw new Error('Firebase returned an invalid key while saving bulletin post.');
    }
    return result['name'];
  }

  async saveBulletinReaction(
    postId: string,
    userId: string,
    reaction: BulletinReaction,
  ): Promise<void> {
    const url = `${DATABASE_URL}bulletin_board/posts/${encodeFirebaseKey(postId)}/reactions/${encodeFirebaseKey(userId)}.json`;
    await this.putJson(url, reaction, 'bulletin post reaction');
  }

  async saveBulletinComment(postId: string, comment: BulletinComment): Promise<void> {
    const url = `${DATABASE_URL}bulletin_board/posts/${encodeFirebaseKey(postId)}/comments.json`;
    await this.appendJson(url, comment, 'bulletin post comment');
  }

  async loadUserProfile(userId: string): Promise<UserProfile | null> {
    const key = encodeFirebaseKey(userId);
    const value = await this.readJson(`${DATABASE_URL}users/${key}.json`, 'user profile');
    if (value === null) {
      return null;
    }
    if (
      !isRecord(value) ||
      typeof value['id'] !== 'string' ||
      value['id'] !== userId ||
      typeof value['name'] !== 'string' ||
      typeof value['description'] !== 'string' ||
      (value['photo'] !== undefined &&
        value['photo'] !== null &&
        typeof value['photo'] !== 'string') ||
      typeof value['initials'] !== 'string'
    ) {
      throw new Error('Firebase returned an invalid user profile.');
    }

    return {
      id: value['id'],
      name: value['name'],
      description: value['description'],
      photo: value['photo'] ?? null,
      initials: value['initials'],
    };
  }

  async saveUserProfile(profile: UserProfile): Promise<void> {
    const url = `${DATABASE_URL}users/${encodeFirebaseKey(profile.id)}.json`;
    await this.putJson(url, profile, 'user profile');
  }

  private async readJson(url: string, label: string): Promise<unknown> {
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`Firebase returned HTTP ${response.status} while loading ${label}.`);
    }

    return response.json();
  }

  private async appendJson(url: string, value: unknown, label: string): Promise<void> {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(value),
    });
    if (!response.ok) {
      throw new Error(`Firebase returned HTTP ${response.status} while saving ${label}.`);
    }
  }

  private async putJson(url: string, value: unknown, label: string): Promise<void> {
    const response = await fetch(url, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(value),
    });
    if (!response.ok) {
      throw new Error(`Firebase returned HTTP ${response.status} while saving ${label}.`);
    }
  }
}

function parseCollection<T>(data: unknown, parse: (value: unknown) => T): T[] {
  if (data === null) {
    return [];
  }
  if (!isRecord(data)) {
    throw new Error('Firebase returned an invalid collection.');
  }

  return Object.entries(data)
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([, value]) => parse(value));
}

function parseKeyedCollection<T>(
  data: unknown,
  parse: (value: unknown) => T,
): Array<{ id: string; value: T }> {
  if (data === null) {
    return [];
  }
  if (!isRecord(data)) {
    throw new Error('Firebase returned an invalid collection.');
  }

  return Object.entries(data)
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([id, value]) => ({ id, value: parse(value) }));
}

function parseChatTurn(value: unknown): ChatTurn {
  if (
    !isRecord(value) ||
    typeof value['userMessage'] !== 'string' ||
    typeof value['assistantMessage'] !== 'string' ||
    typeof value['createdAt'] !== 'string' ||
    !Number.isFinite(Date.parse(value['createdAt']))
  ) {
    throw new Error('Firebase returned an invalid chat turn.');
  }

  return {
    userMessage: value['userMessage'],
    assistantMessage: value['assistantMessage'],
    createdAt: value['createdAt'],
  };
}

function parseBulletinPost(value: unknown): Omit<BulletinBoardEntry, 'id'> {
  if (
    !isRecord(value) ||
    typeof value['personality'] !== 'string' ||
    typeof value['text'] !== 'string' ||
    typeof value['createdAt'] !== 'string' ||
    !Number.isFinite(Date.parse(value['createdAt']))
  ) {
    throw new Error('Firebase returned an invalid bulletin post.');
  }

  return {
    personality: value['personality'],
    text: value['text'],
    createdAt: value['createdAt'],
    ...parseBulletinPostActivity(value),
  };
}

function parseBulletinPostActivity(value: Record<string, unknown>): {
  reactions: BulletinReactions;
  comments: BulletinComment[];
} {
  const rawReactions = value['reactions'] ?? {};
  const rawComments = value['comments'] ?? [];
  if (!isRecord(rawReactions) || (!Array.isArray(rawComments) && !isRecord(rawComments))) {
    throw new Error('Firebase returned invalid bulletin post activity.');
  }

  const reactionEntries = Object.entries(rawReactions);
  const isLegacyReactions = reactionEntries.every(([, item]) => typeof item === 'number');
  let reactions: BulletinReactions;
  if (isLegacyReactions && reactionEntries.length > 0) {
    reactions = {
      community: {
        name: 'Community',
        counts: Object.fromEntries(
          reactionEntries.map(([emoji, count]) => {
            if (!emoji || !isValidCount(count)) {
              throw new Error('Firebase returned invalid bulletin post reactions.');
            }
            return [emoji, count];
          }),
        ),
      },
    };
  } else {
    reactions = Object.fromEntries(
      reactionEntries.map(([userId, item]) => {
        if (
          !userId ||
          !isRecord(item) ||
          typeof item['name'] !== 'string' ||
          !isRecord(item['counts'])
        ) {
          throw new Error('Firebase returned invalid bulletin post reactions.');
        }
        const counts = Object.fromEntries(
          Object.entries(item['counts']).map(([emoji, count]) => {
            if (!emoji || !isValidCount(count)) {
              throw new Error('Firebase returned invalid bulletin post reactions.');
            }
            return [emoji, count];
          }),
        );
        return [userId, { name: item['name'], counts }];
      }),
    );
  }

  const commentEntries = Array.isArray(rawComments)
    ? rawComments.map((comment, index) => [String(index), comment] as const)
    : Object.entries(rawComments).sort(([left], [right]) => left.localeCompare(right));
  const comments = commentEntries.map(([, item]): BulletinComment => {
    if (typeof item === 'string') {
      return { userId: 'community', name: 'Community', text: item, createdAt: '' };
    }
    if (
      !isRecord(item) ||
      typeof item['userId'] !== 'string' ||
      typeof item['name'] !== 'string' ||
      typeof item['text'] !== 'string' ||
      typeof item['createdAt'] !== 'string'
    ) {
      throw new Error('Firebase returned invalid bulletin post comments.');
    }
    return {
      userId: item['userId'],
      name: item['name'],
      text: item['text'],
      createdAt: item['createdAt'],
    };
  });

  return { reactions, comments };
}

function isValidCount(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function encodeFirebaseKey(value: string): string {
  return encodeURIComponent(
    value.replace(/[.#$]/g, '_').replaceAll('/', '_').replaceAll('[', '_').replaceAll(']', '_'),
  );
}
