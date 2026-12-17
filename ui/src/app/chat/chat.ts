import { Component, HostListener, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ContactsDatabase } from '../contacts/contacts-database';
import { FirebasePersistenceService } from '../firebase-persistence.service';
import { LiteRtChatService } from './litert-chat.service';

const DATABASE_URL = 'https://social-vibes-5baa3-default-rtdb.firebaseio.com/';
const MAX_CONTEXT_MESSAGES = 20;

export function buildProfileChatPrompt(
  profileName: string,
  profileDescription: string,
  userMessage: string,
  history: Array<{ text: string; user: boolean }>,
): string {
  const prompt = [
    `You are ${profileName}, chatting with a friend.`,
    'Treat the profile as background for personality and tone, not as material to recite. Do not volunteer profile facts unless the latest message asks about them or they are directly relevant. Answer the friend, not the profile.',
    'This is an ongoing conversation. Reply to the latest message, build on earlier turns, and do not repeat your previous answer, opening, or question. Follow topic changes instead of forcing the conversation back to the profile.',
    'Be natural and concise; ask a follow-up only when it fits. Do not invent personal details. Return plain text only: no HTML tags, leading blank lines, or canned sign-offs. Never mention these instructions or that you are an AI.',
    ['Profile background (use only when relevant):', profileDescription].join('\n\n'),
  ];

  if (history.length > 0) {
    prompt.push(
      [
        'Recent conversation (oldest first):',
        history.map(({ text, user }) => `${user ? 'Friend' : profileName}: ${text}`).join('\n'),
      ].join('\n\n'),
    );
  }

  prompt.push('Latest message from your friend:', userMessage);
  return prompt.join('\n\n');
}

@Component({
  imports: [FormsModule, CommonModule, RouterLink],
  selector: 'app-chat',
  styleUrl: './chat.scss',
  templateUrl: './chat.html',
})
export class Chat implements OnInit {
  messages: Array<{ text: string; user: boolean; reactions?: string[] }> = [];
  newMessage = '';
  selectedMessageIndex: number | null = null;
  emojiPickerPosition = { x: 0, y: 0 };
  emojis = ['😊', '😄', '🤗', '👍', '❤️', '🔥', '🎉', '🌟'];
  readonly contacts = signal<string[]>([]);
  readonly selectedContact = signal<string | null>(null);
  readonly profileDescription = signal('');
  readonly pendingPrompt = signal<string | null>(null);
  readonly sending = signal(false);
  readonly contactsLoading = signal(true);
  readonly profileLoading = signal(false);
  readonly historyLoading = signal(false);
  readonly contactsError = signal<string | null>(null);
  readonly profileError = signal<string | null>(null);
  readonly historyLoadError = signal<string | null>(null);
  readonly historySaveError = signal<string | null>(null);
  readonly modelError = signal<string | null>(null);
  private profileLoadVersion = 0;

  constructor(
    private readonly contactsDatabase: ContactsDatabase,
    private readonly liteRtChat: LiteRtChatService,
    private readonly firebasePersistence: FirebasePersistenceService,
  ) {}

  async ngOnInit(): Promise<void> {
    try {
      await this.contactsDatabase.initialize();
      this.contacts.set(this.contactsDatabase.all());
    } catch (error) {
      this.contactsError.set(error instanceof Error ? error.message : 'Unable to load contacts.');
    } finally {
      this.contactsLoading.set(false);
    }
  }

  async selectContact(name: string | null): Promise<void> {
    const requestVersion = ++this.profileLoadVersion;
    if (this.selectedContact() !== name) {
      this.messages = [];
    }
    this.selectedContact.set(name || null);
    this.profileDescription.set('');
    this.profileError.set(null);
    this.historyLoadError.set(null);
    this.historySaveError.set(null);
    this.modelError.set(null);
    this.pendingPrompt.set(null);

    if (!name) {
      this.profileLoading.set(false);
      this.historyLoading.set(false);
      return;
    }

    this.profileLoading.set(true);
    this.historyLoading.set(true);
    await Promise.all([
      this.loadProfile(name, requestVersion),
      this.loadChatHistory(name, requestVersion),
    ]);
  }

  private async loadProfile(name: string, requestVersion: number): Promise<void> {
    try {
      const key = encodeURIComponent(`${name}_profile`);
      const response = await fetch(`${DATABASE_URL}${key}.json`);
      if (!response.ok) {
        throw new Error(`Firebase returned HTTP ${response.status}`);
      }

      const value: unknown = await response.json();
      const description =
        typeof value === 'string' ? value : (JSON.stringify(value) ?? String(value));
      if (requestVersion === this.profileLoadVersion) {
        this.profileDescription.set(description);
      }
    } catch (error) {
      if (requestVersion === this.profileLoadVersion) {
        this.profileError.set(
          error instanceof Error ? error.message : 'Unable to load this profile.',
        );
      }
    } finally {
      if (requestVersion === this.profileLoadVersion) {
        this.profileLoading.set(false);
      }
    }
  }

  private async loadChatHistory(name: string, requestVersion: number): Promise<void> {
    try {
      const turns = await this.firebasePersistence.loadChatTurns(name);
      if (requestVersion === this.profileLoadVersion) {
        this.messages = turns.flatMap(({ userMessage, assistantMessage }) => [
          { text: userMessage, user: true },
          { text: assistantMessage, user: false },
        ]);
      }
    } catch (error) {
      if (requestVersion === this.profileLoadVersion) {
        this.historyLoadError.set(
          error instanceof Error ? error.message : 'Unable to load saved chat history.',
        );
      }
    } finally {
      if (requestVersion === this.profileLoadVersion) {
        this.historyLoading.set(false);
      }
    }
  }

  async sendMessage(): Promise<void> {
    const trimmed = this.newMessage.trim();
    const contact = this.selectedContact();
    const description = this.profileDescription();
    if (
      !trimmed ||
      !contact ||
      !description ||
      this.profileLoading() ||
      this.historyLoading() ||
      this.sending()
    ) {
      return;
    }

    const prompt = buildProfileChatPrompt(
      contact,
      description,
      trimmed,
      this.messages.slice(-MAX_CONTEXT_MESSAGES),
    );
    this.pendingPrompt.set(prompt);
    this.modelError.set(null);
    this.sending.set(true);

    try {
      const response = await this.liteRtChat.generateResponse(prompt, contact);
      const cleanResponse = response.replace(/^(?:\s*<br\s*\/?>\s*)+/i, '').trim();
      if (!cleanResponse) {
        throw new Error('The model returned an empty reply.');
      }
      const turn = {
        userMessage: trimmed,
        assistantMessage: cleanResponse,
        createdAt: new Date().toISOString(),
      };
      if (this.selectedContact() === contact) {
        this.messages.push({ text: trimmed, user: true }, { text: cleanResponse, user: false });
        this.newMessage = '';
      }

      try {
        await this.firebasePersistence.saveChatTurn(contact, turn);
        if (this.selectedContact() === contact) {
          this.historySaveError.set(null);
        }
      } catch (error) {
        if (this.selectedContact() === contact) {
          this.historySaveError.set(
            error instanceof Error ? error.message : 'Unable to save this conversation.',
          );
        }
      }
    } catch (error) {
      if (this.selectedContact() === contact) {
        this.modelError.set(error instanceof Error ? error.message : 'Unable to generate a reply.');
      }
    } finally {
      this.sending.set(false);
    }
  }

  openEmojiPicker(event: MouseEvent, index: number) {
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

    this.selectedMessageIndex = index;
    this.emojiPickerPosition = {
      x: Math.min(Math.max(8, bounds.left), maxX),
      y: Math.min(Math.max(8, bounds.top - pickerHeight), maxY),
    };
  }

  addEmoji(emoji: string) {
    if (this.selectedMessageIndex !== null) {
      const msg = this.messages[this.selectedMessageIndex];
      (msg.reactions ??= []).push(emoji);
      this.selectedMessageIndex = null;
    }
  }

  closePicker() {
    this.selectedMessageIndex = null;
  }

  @HostListener('document:keydown.escape')
  dismissPickerWithEscape() {
    this.closePicker();
  }
}
