import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormsModule } from '@angular/forms';
import { provideRouter } from '@angular/router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ContactsDatabase } from '../contacts/contacts-database';
import { FirebasePersistenceService } from '../firebase-persistence.service';
import { Chat } from './chat';
import { LiteRtChatService } from './litert-chat.service';

describe('Chat', () => {
  let component: Chat;
  let fixture: ComponentFixture<Chat>;
  let fetchSpy: ReturnType<typeof vi.spyOn>;
  let generateResponse: ReturnType<typeof vi.fn>;
  let loadChatTurns: ReturnType<typeof vi.fn>;
  let saveChatTurn: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify('Sunny is kind, positive, and always friendly.'), {
        status: 200,
      }),
    );
    generateResponse = vi.fn().mockResolvedValue('I am doing well!');
    loadChatTurns = vi.fn().mockResolvedValue([]);
    saveChatTurn = vi.fn().mockResolvedValue(undefined);

    await TestBed.configureTestingModule({
      imports: [Chat, FormsModule],
      providers: [
        provideRouter([]),
        {
          provide: ContactsDatabase,
          useValue: {
            initialize: vi.fn().mockResolvedValue(undefined),
            all: vi.fn().mockReturnValue(['sunny']),
          },
        },
        {
          provide: LiteRtChatService,
          useValue: { generateResponse },
        },
        {
          provide: FirebasePersistenceService,
          useValue: { loadChatTurns, saveChatTurn },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(Chat);
    component = fixture.componentInstance;
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('adds an emoji reaction without changing the message text', async () => {
    component.messages.push({ text: 'Hello', user: true });
    fixture.detectChanges();
    await vi.waitFor(() => expect(component.contactsLoading()).toBe(false));
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Hello');
    const trigger = fixture.nativeElement.querySelector('.emoji-trigger') as HTMLButtonElement;
    trigger.click();
    fixture.detectChanges();

    (fixture.nativeElement.querySelector('.emoji-picker .close') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(component.selectedMessageIndex).toBeNull();
    expect(component.messages[0].reactions).toBeUndefined();

    trigger.click();
    fixture.detectChanges();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    fixture.detectChanges();

    expect(component.selectedMessageIndex).toBeNull();
    expect(component.messages[0].reactions).toBeUndefined();

    trigger.click();
    fixture.detectChanges();
    const emoji = fixture.nativeElement.querySelector('.emoji-option') as HTMLButtonElement;
    emoji.click();
    fixture.detectChanges();

    expect(component.messages[0].text).toBe('Hello');
    expect(component.messages[0].reactions).toEqual(['😊']);
    const reaction = fixture.nativeElement.querySelector('.reaction-bubble') as HTMLElement;
    expect(reaction.textContent.trim()).toBe('😊');
    expect(reaction.closest('.bubble')).toBeNull();
    expect(reaction.parentElement?.classList.contains('bubble-container')).toBe(true);
    expect(component.selectedMessageIndex).toBeNull();
  });

  it('loads one contact and includes its profile description in the prompt', async () => {
    fixture.detectChanges();
    await vi.waitFor(() => expect(component.contactsLoading()).toBe(false));
    fixture.detectChanges();

    const sendButton = fixture.nativeElement.querySelector('.send-button') as HTMLButtonElement;
    expect(sendButton.disabled).toBe(true);

    await component.selectContact('sunny');
    await vi.waitFor(() => expect(component.profileLoading()).toBe(false));
    component.newMessage = 'How are you?';
    generateResponse
      .mockResolvedValueOnce('<br />\nI am doing well!')
      .mockResolvedValueOnce('The quiet has been lovely.');
    fixture.detectChanges();

    expect(fetchSpy).toHaveBeenCalledWith(
      'https://social-vibes-5baa3-default-rtdb.firebaseio.com/sunny_profile.json',
    );
    expect(sendButton.disabled).toBe(false);

    await component.sendMessage();

    const firstPrompt = component.pendingPrompt() ?? '';
    expect(firstPrompt).toContain('Treat the profile as background for personality and tone');
    expect(firstPrompt).toContain('do not repeat your previous answer');
    expect(firstPrompt).toContain('Return plain text only');
    expect(firstPrompt).toContain('Sunny is kind, positive, and always friendly.');
    expect(firstPrompt).toContain('How are you?');
    expect(generateResponse).toHaveBeenNthCalledWith(1, firstPrompt, 'sunny');
    expect(fixture.nativeElement.querySelector('.input-wrapper .send-button')).toBeNull();
    expect(component.messages).toEqual([
      { text: 'How are you?', user: true },
      { text: 'I am doing well!', user: false },
    ]);
    expect(component.modelError()).toBeNull();

    component.newMessage = 'What made it a good day?';
    await component.sendMessage();

    const secondPrompt = component.pendingPrompt() ?? '';
    expect(secondPrompt).toContain('Sunny is kind, positive, and always friendly.');
    expect(secondPrompt).toContain('Recent conversation (oldest first):');
    expect(secondPrompt).toContain('Friend: How are you?');
    expect(secondPrompt).toContain('sunny: I am doing well!');
    expect(secondPrompt).toContain('What made it a good day?');
    expect(generateResponse).toHaveBeenNthCalledWith(2, secondPrompt, 'sunny');
    expect(component.messages).toEqual([
      { text: 'How are you?', user: true },
      { text: 'I am doing well!', user: false },
      { text: 'What made it a good day?', user: true },
      { text: 'The quiet has been lovely.', user: false },
    ]);
  });

  it('allows the contact chooser to collapse', async () => {
    fixture.detectChanges();
    await vi.waitFor(() => expect(component.contactsLoading()).toBe(false));
    fixture.detectChanges();

    const chooser = fixture.nativeElement.querySelector('.chat-person-bar') as HTMLDetailsElement;
    expect(chooser.open).toBe(true);
    const description = chooser.querySelector('.contact-select-content p') as HTMLParagraphElement;
    expect(description.closest('summary')).toBeNull();

    (fixture.nativeElement.querySelector('.contact-select-heading') as HTMLElement).click();

    expect(chooser.open).toBe(false);
  });

  it('shows inference errors and keeps the message available to retry', async () => {
    generateResponse.mockRejectedValueOnce(new Error('Model is unavailable.'));
    fixture.detectChanges();
    await vi.waitFor(() => expect(component.contactsLoading()).toBe(false));
    await component.selectContact('sunny');
    component.newMessage = 'Hello';

    await component.sendMessage();

    expect(component.modelError()).toBe('Model is unavailable.');
    expect(component.newMessage).toBe('Hello');
    expect(component.messages).toEqual([]);
  });

  it('restores and saves chat turns in Firebase', async () => {
    loadChatTurns.mockResolvedValueOnce([
      {
        userMessage: 'Hi there',
        assistantMessage: 'Hello!',
        createdAt: '2026-01-01T00:00:00.000Z',
      },
    ]);
    fixture.detectChanges();
    await vi.waitFor(() => expect(component.contactsLoading()).toBe(false));

    await component.selectContact('sunny');
    expect(component.messages).toEqual([
      { text: 'Hi there', user: true },
      { text: 'Hello!', user: false },
    ]);

    component.newMessage = 'How are you?';
    await component.sendMessage();

    expect(component.pendingPrompt()).toContain('Friend: Hi there');
    expect(component.pendingPrompt()).toContain('sunny: Hello!');
    expect(saveChatTurn).toHaveBeenCalledWith(
      'sunny',
      expect.objectContaining({
        userMessage: 'How are you?',
        assistantMessage: 'I am doing well!',
      }),
    );
    expect(component.messages).toHaveLength(4);
  });
});
