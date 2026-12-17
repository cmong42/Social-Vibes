import { CommonModule } from '@angular/common';
import {
  Component,
  HostListener,
  Input,
  OnChanges,
  OnInit,
  SimpleChanges,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import {
  FirebasePersistenceService,
  type BulletinComment,
  type BulletinReactions,
  type BulletinReaction,
  type UserProfile,
} from '../../firebase-persistence.service';
import { UserSettingsService } from '../../settings/user-settings.service';

const POST_EMOJIS = ['😊', '😄', '🤗', '👍', '❤️', '🔥', '🎉', '🌟'] as const;

export interface BulletinPost {
  id: string;
  personality: string;
  text: string;
  createdAt: Date;
  reactions: BulletinReactions;
  comments: BulletinComment[];
}

@Component({
  imports: [CommonModule, FormsModule, RouterLink],
  selector: 'app-post',
  styleUrl: './post.scss',
  templateUrl: './post.html',
})
export class Post implements OnChanges, OnInit {
  @Input({ required: true }) post!: BulletinPost;

  readonly emojis = POST_EMOJIS;
  readonly reactions = signal<BulletinReactions>({});
  readonly comments = signal<BulletinComment[]>([]);
  readonly activitySaveError = signal<string | null>(null);
  readonly userError = signal<string | null>(null);
  readonly currentUser = signal<UserProfile | null>(null);
  readonly userLoading = signal(true);
  newComment = '';
  selectedEmojiPicker = false;
  emojiPickerPosition = { x: 0, y: 0 };
  private reactionSaveQueue: Promise<void> = Promise.resolve();

  constructor(
    private readonly firebasePersistence: FirebasePersistenceService,
    private readonly userSettings: UserSettingsService,
  ) {}

  ngOnChanges(changes: SimpleChanges): void {
    if (!changes['post']) {
      return;
    }

    this.reactions.update((reactions) => this.mergeReactions(reactions, this.post.reactions));
    this.comments.update((comments) => {
      const existing = new Set(
        comments.map(({ userId, createdAt, text }) => `${userId}\n${createdAt}\n${text}`),
      );
      return [
        ...comments,
        ...this.post.comments.filter(
          ({ userId, createdAt, text }) => !existing.has(`${userId}\n${createdAt}\n${text}`),
        ),
      ];
    });
  }

  async ngOnInit(): Promise<void> {
    try {
      this.currentUser.set(await this.userSettings.loadProfile());
    } catch (error) {
      this.userError.set(error instanceof Error ? error.message : 'Unable to load your profile.');
    } finally {
      this.userLoading.set(false);
    }
  }

  get addedReactions(): Array<{
    emoji: (typeof POST_EMOJIS)[number];
    count: number;
    mine: number;
  }> {
    const userId = this.currentUser()?.id;
    return this.emojis
      .map((emoji) => {
        const reactions = this.reactions();
        return {
          emoji,
          count: Object.values(reactions).reduce(
            (total, reaction) => total + (reaction.counts[emoji] ?? 0),
            0,
          ),
          mine: userId ? (reactions[userId]?.counts[emoji] ?? 0) : 0,
        };
      })
      .filter((reaction) => reaction.count > 0);
  }

  openEmojiPicker(event: MouseEvent): void {
    event.preventDefault();
    const target = event.currentTarget;
    if (!(target instanceof HTMLElement)) {
      return;
    }

    const bounds = target.getBoundingClientRect();
    const pickerWidth = 240;
    const pickerHeight = 120;
    const maxX = Math.max(8, window.innerWidth - pickerWidth - 8);
    const maxY = Math.max(8, window.innerHeight - pickerHeight - 8);
    this.emojiPickerPosition = {
      x: Math.min(Math.max(8, bounds.left), maxX),
      y: Math.min(Math.max(8, bounds.top - pickerHeight), maxY),
    };
    this.selectedEmojiPicker = true;
  }

  addEmoji(emoji: (typeof POST_EMOJIS)[number]): void {
    const user = this.currentUser();
    if (!user?.name.trim()) {
      return;
    }
    this.reactions.update((reactions) => {
      const current = reactions[user.id] ?? { name: user.name, counts: {} };
      return {
        ...reactions,
        [user.id]: {
          name: user.name,
          counts: { ...current.counts, [emoji]: (current.counts[emoji] ?? 0) + 1 },
        },
      };
    });
    this.closePicker();
    this.saveReaction(user.id);
  }

  addComment(): void {
    const comment = this.newComment.trim();
    const user = this.currentUser();
    if (!comment || !user?.name.trim()) {
      return;
    }

    const savedComment: BulletinComment = {
      userId: user.id,
      name: user.name,
      text: comment,
      createdAt: new Date().toISOString(),
    };
    this.comments.update((comments) => [...comments, savedComment]);
    this.newComment = '';
    void this.firebasePersistence
      .saveBulletinComment(this.post.id, savedComment)
      .then(() => this.activitySaveError.set(null))
      .catch((error: unknown) => {
        this.activitySaveError.set(
          error instanceof Error ? error.message : 'Unable to save this comment.',
        );
      });
  }

  closePicker(): void {
    this.selectedEmojiPicker = false;
  }

  @HostListener('document:keydown.escape')
  dismissPickerWithEscape(): void {
    this.closePicker();
  }

  private saveReaction(userId: string): void {
    const reaction: BulletinReaction = { ...this.reactions()[userId] };
    this.reactionSaveQueue = this.reactionSaveQueue
      .then(() => this.firebasePersistence.saveBulletinReaction(this.post.id, userId, reaction))
      .then(() => this.activitySaveError.set(null))
      .catch((error: unknown) => {
        this.activitySaveError.set(
          error instanceof Error ? error.message : 'Unable to save this reaction.',
        );
      });
  }

  private mergeReactions(
    current: BulletinReactions,
    incoming: BulletinReactions,
  ): BulletinReactions {
    const merged = { ...current };
    for (const [userId, reaction] of Object.entries(incoming)) {
      const currentReaction = merged[userId];
      const counts = { ...currentReaction?.counts };
      for (const [emoji, count] of Object.entries(reaction.counts)) {
        counts[emoji] = Math.max(counts[emoji] ?? 0, count);
      }
      merged[userId] = { name: reaction.name, counts };
    }
    return merged;
  }
}
