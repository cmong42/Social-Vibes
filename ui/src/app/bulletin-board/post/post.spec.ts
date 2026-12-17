import { ComponentFixture, TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { FirebasePersistenceService } from '../../firebase-persistence.service';
import { UserSettingsService } from '../../settings/user-settings.service';
import { Post } from './post';

describe('Post', () => {
  let component: Post;
  let fixture: ComponentFixture<Post>;
  let saveBulletinReaction: ReturnType<typeof vi.fn>;
  let saveBulletinComment: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    saveBulletinReaction = vi.fn().mockResolvedValue(undefined);
    saveBulletinComment = vi.fn().mockResolvedValue(undefined);
    await TestBed.configureTestingModule({
      imports: [Post],
      providers: [
        {
          provide: FirebasePersistenceService,
          useValue: { saveBulletinReaction, saveBulletinComment },
        },
        {
          provide: UserSettingsService,
          useValue: {
            loadProfile: vi.fn().mockResolvedValue({
              id: 'user-1',
              name: 'Avery',
              description: '',
              photo: null,
              initials: 'A',
            }),
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(Post);
    fixture.componentRef.setInput('post', {
      id: 'firebase-post-1',
      personality: 'Avery',
      text: 'Hello from the board!',
      createdAt: new Date('2026-11-08T12:00:00Z'),
      reactions: {
        'other-user': { name: 'Bea', counts: { '❤️': 3 } },
      },
      comments: [],
    });
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('counts the current user reactions and attributes saved comments', async () => {
    component.addEmoji('❤️');
    component.addEmoji('❤️');
    component.addEmoji('👍');

    expect(component.addedReactions).toEqual([
      { emoji: '👍', count: 1, mine: 1 },
      { emoji: '❤️', count: 5, mine: 2 },
    ]);

    component.newComment = '  Great post!  ';
    component.addComment();

    expect(component.newComment).toBe('');

    component.newComment = '   ';
    component.addComment();

    expect(component.comments()).toEqual([
      {
        userId: 'user-1',
        name: 'Avery',
        text: 'Great post!',
        createdAt: expect.any(String),
      },
    ]);
    await vi.waitFor(() => {
      expect(saveBulletinReaction).toHaveBeenCalledTimes(3);
      expect(saveBulletinComment).toHaveBeenCalledTimes(1);
    });
    expect(saveBulletinReaction).toHaveBeenLastCalledWith('firebase-post-1', 'user-1', {
      name: 'Avery',
      counts: { '❤️': 2, '👍': 1 },
    });
    expect(saveBulletinComment).toHaveBeenCalledWith(
      'firebase-post-1',
      expect.objectContaining({ userId: 'user-1', name: 'Avery', text: 'Great post!' }),
    );
  });
});
