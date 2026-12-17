import { Injectable } from '@angular/core';
import { getBackendOrigin } from './backend-url';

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

@Injectable({ providedIn: 'root' })
export class ApiPersistenceService {
  async loadChatTurns(profileName: string): Promise<ChatTurn[]> {
    const data = await this.readJson(
      `${this.apiBaseUrl()}/chat-history/${encodeURIComponent(profileName)}`,
      'chat history',
    );
    return parseCollection(data, parseChatTurn);
  }

  async saveChatTurn(profileName: string, turn: ChatTurn): Promise<void> {
    await this.writeJson(
      `${this.apiBaseUrl()}/chat-history/${encodeURIComponent(profileName)}`,
      'POST',
      turn,
      'chat history',
    );
  }

  async loadBulletinPosts(limit: number): Promise<BulletinBoardEntry[]> {
    const query = new URLSearchParams({ limit: String(limit) });
    const data = await this.readJson(`${this.apiBaseUrl()}/bulletin/posts?${query}`, 'bulletin posts');
    return parseCollection(data, parseBulletinPost);
  }

  async saveBulletinPost(post: Omit<BulletinBoardEntry, 'id'>): Promise<string> {
    const result = await this.writeJson(
      `${this.apiBaseUrl()}/bulletin/posts`,
      'POST',
      post,
      'bulletin post',
    );
    if (!isRecord(result) || typeof result['id'] !== 'string' || !result['id']) {
      throw new Error('Backend returned an invalid bulletin post ID.');
    }
    return result['id'];
  }

  async saveBulletinReaction(
    postId: string,
    userId: string,
    reaction: BulletinReaction,
  ): Promise<void> {
    await this.writeJson(
      `${this.apiBaseUrl()}/bulletin/posts/${encodeURIComponent(postId)}/reactions/${encodeURIComponent(userId)}`,
      'PUT',
      reaction,
      'bulletin post reaction',
    );
  }

  async saveBulletinComment(postId: string, comment: BulletinComment): Promise<void> {
    await this.writeJson(
      `${this.apiBaseUrl()}/bulletin/posts/${encodeURIComponent(postId)}/comments`,
      'POST',
      comment,
      'bulletin post comment',
    );
  }

  async loadUserProfile(userId: string): Promise<UserProfile | null> {
    const value = await this.readJson(
      `${this.apiBaseUrl()}/users/${encodeURIComponent(userId)}`,
      'user profile',
    );
    if (value === null) return null;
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
      throw new Error('Backend returned an invalid user profile.');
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
    await this.writeJson(
      `${this.apiBaseUrl()}/users/${encodeURIComponent(profile.id)}`,
      'PUT',
      profile,
      'user profile',
    );
  }

  private async readJson(url: string, label: string): Promise<unknown> {
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`Backend returned HTTP ${response.status} while loading ${label}.`);
    }
    return response.json();
  }

  private apiBaseUrl(): string {
    return `${getBackendOrigin()}/api`;
  }

  private async writeJson(
    url: string,
    method: 'POST' | 'PUT',
    value: unknown,
    label: string,
  ): Promise<unknown> {
    const response = await fetch(url, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(value),
    });
    if (!response.ok) {
      throw new Error(`Backend returned HTTP ${response.status} while saving ${label}.`);
    }
    if (response.status === 204 || response.status === 201 && !response.headers.get('content-type')) {
      return null;
    }
    const contentType = response.headers.get('content-type') ?? '';
    return contentType.includes('application/json') ? response.json() : null;
  }
}

function parseCollection<T>(data: unknown, parse: (value: unknown) => T): T[] {
  if (!Array.isArray(data)) {
    throw new Error('Backend returned an invalid collection.');
  }
  return data.map(parse);
}

function parseChatTurn(value: unknown): ChatTurn {
  if (
    !isRecord(value) ||
    typeof value['userMessage'] !== 'string' ||
    typeof value['assistantMessage'] !== 'string' ||
    !isValidDate(value['createdAt'])
  ) {
    throw new Error('Backend returned an invalid chat turn.');
  }
  return {
    userMessage: value['userMessage'],
    assistantMessage: value['assistantMessage'],
    createdAt: value['createdAt'],
  };
}

function parseBulletinPost(value: unknown): BulletinBoardEntry {
  if (
    !isRecord(value) ||
    typeof value['id'] !== 'string' ||
    typeof value['personality'] !== 'string' ||
    typeof value['text'] !== 'string' ||
    !isValidDate(value['createdAt'])
  ) {
    throw new Error('Backend returned an invalid bulletin post.');
  }
  const rawReactions = value['reactions'] ?? {};
  const rawComments = value['comments'] ?? [];
  if (!isRecord(rawReactions) || !Array.isArray(rawComments)) {
    throw new Error('Backend returned invalid bulletin post activity.');
  }
  const reactions = Object.fromEntries(
    Object.entries(rawReactions).map(([userId, reaction]) => {
      if (!userId || !isRecord(reaction) || typeof reaction['name'] !== 'string' ||
        !isRecord(reaction['counts']) ||
        !Object.entries(reaction['counts']).every(([emoji, count]) =>
          Boolean(emoji) && isValidCount(count))) {
        throw new Error('Backend returned invalid bulletin post reactions.');
      }
      return [userId, { name: reaction['name'], counts: reaction['counts'] as Record<string, number> }];
    }),
  );
  const comments = rawComments.map((comment): BulletinComment => {
    if (
      !isRecord(comment) ||
      typeof comment['userId'] !== 'string' ||
      typeof comment['name'] !== 'string' ||
      typeof comment['text'] !== 'string' ||
      typeof comment['createdAt'] !== 'string'
    ) {
      throw new Error('Backend returned invalid bulletin post comments.');
    }
    return {
      userId: comment['userId'],
      name: comment['name'],
      text: comment['text'],
      createdAt: comment['createdAt'],
    };
  });
  return {
    id: value['id'],
    personality: value['personality'],
    text: value['text'],
    createdAt: value['createdAt'],
    reactions,
    comments,
  };
}

function isValidCount(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0;
}

function isValidDate(value: unknown): value is string {
  return typeof value === 'string' && Number.isFinite(Date.parse(value));
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}
