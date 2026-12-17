import { afterEach, describe, expect, it, vi } from 'vitest';
import { Capacitor } from '@capacitor/core';
import { ChatGenerationService } from './chat-generation.service';

describe('ChatGenerationService', () => {
  afterEach(() => vi.restoreAllMocks());

  it('sends the complete prompt to the backend and returns its reply', async () => {
    vi.spyOn(Capacitor, 'getPlatform').mockReturnValue('android');
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ reply: 'Hello from the backend.' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    await expect(
      new ChatGenerationService().generateResponse('You are Sunny. Say hello.'),
    ).resolves.toBe('Hello from the backend.');

    expect(fetchSpy).toHaveBeenCalledWith('http://100.112.113.39:3000/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt: 'You are Sunny. Say hello.' }),
    });
  });

  it('reports the backend address when it cannot be reached', async () => {
    vi.spyOn(Capacitor, 'getPlatform').mockReturnValue('android');
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new TypeError('Failed to fetch'));

    await expect(new ChatGenerationService().generateResponse('Hello')).rejects.toThrow(
      'Unable to reach the chat backend at http://100.112.113.39:3000/chat.',
    );
  });
});
