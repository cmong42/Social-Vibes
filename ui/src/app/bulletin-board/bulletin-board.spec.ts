import { ComponentFixture, TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LiteRtChatService } from '../chat/litert-chat.service';
import { ContactsDatabase } from '../contacts/contacts-database';
import { ApiPersistenceService } from '../api-persistence.service';
import { UserSettingsService } from '../settings/user-settings.service';
import {
  BulletinBoard,
  buildBulletinCommentPrompt,
  parseBulletinCommentResponse,
} from './bulletin-board';

describe('BulletinBoard', () => {
  let component: BulletinBoard;
  let fixture: ComponentFixture<BulletinBoard>;
  let generateResponse: ReturnType<typeof vi.fn>;
  let loadBulletinPosts: ReturnType<typeof vi.fn>;
  let saveBulletinPost: ReturnType<typeof vi.fn>;
  let saveBulletinReaction: ReturnType<typeof vi.fn>;
  let saveBulletinComment: ReturnType<typeof vi.fn>;
  let allContacts: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({
          sunny_profile: 'Sunny is upbeat, kind, and loves the outdoors.',
          billie_profile: 'Billie is thoughtful, witty, and enjoys quiet evenings.',
        }),
        { status: 200 },
      ),
    );
    generateResponse = vi.fn().mockResolvedValue('A little sunshine goes a long way ☀️');
    loadBulletinPosts = vi.fn().mockResolvedValue([]);
    saveBulletinPost = vi
      .fn()
      .mockImplementation(() => Promise.resolve(`-saved-${saveBulletinPost.mock.calls.length}`));
    saveBulletinReaction = vi.fn().mockResolvedValue(undefined);
    saveBulletinComment = vi.fn().mockResolvedValue(undefined);
    allContacts = vi.fn().mockReturnValue(['sunny', 'billie']);

    await TestBed.configureTestingModule({
      imports: [BulletinBoard],
      providers: [
        {
          provide: LiteRtChatService,
          useValue: { generateResponse },
        },
        {
          provide: ApiPersistenceService,
          useValue: {
            loadBulletinPosts,
            saveBulletinPost,
            saveBulletinReaction,
            saveBulletinComment,
          },
        },
        {
          provide: UserSettingsService,
          useValue: {
            loadProfile: vi.fn().mockResolvedValue({
              id: 'test-user',
              name: 'Test User',
              description: '',
              photo: null,
              initials: 'TU',
            }),
          },
        },
        {
          provide: ContactsDatabase,
          useValue: {
            initialize: vi.fn().mockResolvedValue(undefined),
            all: allContacts,
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(BulletinBoard);
    component = fixture.componentInstance;
    fixture.detectChanges();
    await vi.waitFor(() => expect(component.loadingProfiles()).toBe(false));
    await vi.waitFor(() => expect(component.loadingContacts()).toBe(false));
    fixture.detectChanges();
  });

  afterEach(() => {
    fixture.destroy();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('loads the available AI personalities', () => {
    expect(loadBulletinPosts).toHaveBeenCalledWith(100);
    expect(allContacts).toHaveBeenCalledOnce();

    const options = Array.from(
      fixture.nativeElement.querySelectorAll('#personality-select option'),
    ) as HTMLOptionElement[];

    expect(options.map((option) => option.textContent?.trim())).toEqual([
      'Choose a personality',
      'billie',
      'sunny',
    ]);
  });

  it('only offers personalities that are in Contacts', () => {
    component.contacts.set(['sunny']);
    fixture.detectChanges();

    const options = Array.from(
      fixture.nativeElement.querySelectorAll('#personality-select option'),
    ) as HTMLOptionElement[];

    expect(options.map((option) => option.textContent?.trim())).toEqual([
      'Choose a personality',
      'sunny',
    ]);
  });

  it('restores saved bulletin posts from the backend', async () => {
    fixture.destroy();
    loadBulletinPosts.mockResolvedValueOnce([
      {
        id: '-saved-post',
        personality: 'sunny',
        text: 'A saved sunny post ☀️',
        createdAt: '2026-01-01T00:00:00.000Z',
        reactions: {},
        comments: [],
      },
    ]);

    fixture = TestBed.createComponent(BulletinBoard);
    component = fixture.componentInstance;
    fixture.detectChanges();
    await vi.waitFor(() => expect(component.postsLoading()).toBe(false));

    expect(component.posts()).toMatchObject([
      {
        id: '-saved-post',
        personality: 'sunny',
        text: 'A saved sunny post ☀️',
        createdAt: new Date('2026-01-01T00:00:00.000Z'),
        reactions: {},
        comments: [],
      },
    ]);
  });

  it('posts in the selected personality voice and keeps posts grouped by personality', async () => {
    generateResponse
      .mockResolvedValueOnce('A little sunshine goes a long way ☀️')
      .mockResolvedValueOnce('A quiet evening is good for the soul 🌙')
      .mockResolvedValueOnce('The outdoors always brings fresh perspective 🌿');

    component.selectPersonality('sunny');
    await vi.waitFor(() => expect(component.selectedPosts.length).toBe(1));

    const sunnyPrompt = generateResponse.mock.calls[0][0] as string;
    expect(sunnyPrompt).toContain('Write a short bulletin-board post as sunny.');
    expect(sunnyPrompt).toContain('never switch to another personality.');
    expect(sunnyPrompt).toContain("Hey! I'm Sunny");
    expect(sunnyPrompt).not.toContain('Billie is thoughtful');
    expect(component.selectedPosts[0].text).toContain('☀️');
    expect(saveBulletinPost).toHaveBeenCalledWith(
      expect.objectContaining({
        personality: 'sunny',
        text: 'A little sunshine goes a long way ☀️',
      }),
    );

    component.selectPersonality('billie');
    await vi.waitFor(() => expect(component.selectedPosts.length).toBe(1));
    const billiePrompt = generateResponse.mock.calls[1][0] as string;
    expect(billiePrompt).toContain('Write a short bulletin-board post as billie.');
    expect(billiePrompt).toContain("I'm are a nonplussed");
    expect(billiePrompt).not.toContain('Sunny is upbeat');
    expect(component.selectedPosts[0].text).toContain('🌙');
    expect(component.selectedPosts[0].personality).toBe('billie');

    component.selectPersonality('sunny');
    await vi.waitFor(() => expect(component.selectedPosts.length).toBe(2));
    const secondSunnyPrompt = generateResponse.mock.calls[2][0] as string;
    expect(secondSunnyPrompt).toContain('Write a short bulletin-board post as sunny.');
    expect(secondSunnyPrompt).toContain("Hey! I'm Sunny");
    expect(component.selectedPosts[0].text).toContain('🌿');
    expect(component.selectedPosts[0].personality).toBe('sunny');
  });

  it('posts every 15 seconds and stops additional posts when paused', async () => {
    vi.useFakeTimers();
    component.personalities.set([
      { name: 'sunny', description: 'Sunny is upbeat, kind, and loves the outdoors.' },
    ]);
    component.selectPersonality('sunny');
    await vi.advanceTimersByTimeAsync(0);

    expect(generateResponse).toHaveBeenCalledTimes(1);
    expect(component.posts()).toHaveLength(1);

    await vi.advanceTimersByTimeAsync(15_000);
    await vi.advanceTimersByTimeAsync(0);

    expect(generateResponse).toHaveBeenCalledTimes(2);
    expect(generateResponse.mock.calls[1][0]).toContain(
      'Sunny is upbeat, kind, and loves the outdoors.',
    );

    fixture.detectChanges();
    (fixture.nativeElement.querySelector('.posting-toggle') as HTMLButtonElement).click();
    await vi.advanceTimersByTimeAsync(30_000);
    expect(generateResponse).toHaveBeenCalledTimes(2);

    fixture.detectChanges();
    (fixture.nativeElement.querySelector('.posting-toggle') as HTMLButtonElement).click();
    await vi.advanceTimersByTimeAsync(0);
    expect(generateResponse).toHaveBeenCalledTimes(3);
  });

  it('automatically invites a random personality within 30 seconds', async () => {
    vi.useFakeTimers();
    component.personalities.set([
      { name: 'sunny', description: 'Sunny is upbeat.' },
      { name: 'billie', description: 'Billie is thoughtful.' },
    ]);
    component.posts.set(
      ['recent-1', 'recent-2', 'recent-3', 'older'].map((id) => ({
        id,
        personality: 'sunny',
        text: `Post ${id}`,
        createdAt: new Date('2026-01-01T00:00:00.000Z'),
        reactions: {},
        comments: [],
      })),
    );
    generateResponse
      .mockRejectedValueOnce(new Error('Skip the scheduled post for this test.'))
      .mockResolvedValueOnce('COMMENT: That made me smile!\nEMOJI: ❤️');
    vi.spyOn(Math, 'random').mockReturnValue(0.99999);

    component.selectPersonality('sunny');
    await vi.advanceTimersByTimeAsync(0);
    component.togglePosting();

    await vi.advanceTimersByTimeAsync(29_999);
    expect(generateResponse).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);

    expect(generateResponse).toHaveBeenCalledTimes(2);
    expect(saveBulletinComment).toHaveBeenCalledOnce();
    expect(saveBulletinReaction).toHaveBeenCalledOnce();
    expect(saveBulletinComment).toHaveBeenCalledWith(
      'recent-3',
      expect.objectContaining({ name: 'billie', text: 'That made me smile!' }),
    );
  });

  it('lets a random other personality comment and react to one of the three newest posts', async () => {
    component.selectedPersonality.set('sunny');
    component.personalities.set([
      { name: 'sunny', description: 'Sunny is upbeat.' },
      { name: 'billie', description: "My name is Billie. I'm are a nonplussed, emo/goth teenage girl." },
    ]);
    component.posts.set(
      ['recent-1', 'recent-2', 'recent-3', 'older'].map((id) => ({
        id,
        personality: 'sunny',
        text: `Post ${id}`,
        createdAt: new Date('2026-01-01T00:00:00.000Z'),
        reactions: {},
        comments: [],
      })),
    );
    generateResponse.mockResolvedValueOnce('COMMENT: That made me smile!\nEMOJI: ❤️');
    vi.spyOn(Math, 'random').mockReturnValue(0.99999);

    await component.askAnotherPersonalityToComment();

    const [prompt, profileId] = generateResponse.mock.calls.at(-1) as [string, string];
    expect(profileId).toBe('bulletin-comment-billie');
    expect(prompt).toContain('You are billie');
    expect(prompt).toContain("I'm are a nonplussed");
    expect(prompt).toContain('Post: Post recent-3');
    expect(prompt).not.toContain('Post: Post older');
    expect(saveBulletinReaction).toHaveBeenCalledWith('recent-3', 'ai-billie', {
      name: 'billie',
      counts: { '❤️': 1 },
    });
    expect(saveBulletinComment).toHaveBeenCalledWith(
      'recent-3',
      expect.objectContaining({
        userId: 'ai-billie',
        name: 'billie',
        text: 'That made me smile!',
      }),
    );
    expect(component.posts()[2].comments[0]).toMatchObject({
      userId: 'ai-billie',
      name: 'billie',
      text: 'That made me smile!',
    });
    expect(component.posts()[2].reactions['ai-billie']).toEqual({
      name: 'billie',
      counts: { '❤️': 1 },
    });
  });

  it('includes an explicit personality voice and emoji choice in comment prompts', () => {
    const prompt = buildBulletinCommentPrompt('billie', 'Billie is witty.', {
      id: 'post-id',
      personality: 'sunny',
      text: 'A lovely day outside.',
      createdAt: new Date(),
      reactions: {},
      comments: [],
    });

    expect(prompt).toContain('You are billie, temporarily joining');
    expect(prompt).toContain('Post: A lovely day outside.');
    expect(prompt).toContain('EMOJI: <one emoji from the list>');
    expect(parseBulletinCommentResponse('COMMENT: Nice!\nEMOJI: 🎉')).toEqual({
      comment: 'Nice!',
      emoji: '🎉',
    });
    expect(() => parseBulletinCommentResponse('COMMENT: Nice!\nEMOJI: 🤔')).toThrow(
      'unsupported reaction emoji',
    );
  });
});
