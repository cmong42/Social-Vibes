import { afterEach, describe, expect, it, vi } from 'vitest';

const { generateLiteRtResponse, getPlatform } = vi.hoisted(() => ({
  generateLiteRtResponse: vi.fn(),
  getPlatform: vi.fn(() => 'android'),
}));

vi.mock('@capacitor/core', () => ({
  Capacitor: { getPlatform },
  registerPlugin: () => ({ generateResponse: generateLiteRtResponse }),
}));

import { LiteRtChatService } from './litert-chat.service';

describe('LiteRtChatService', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    generateLiteRtResponse.mockReset();
    getPlatform.mockReset().mockReturnValue('android');
  });

  it('uses the Android chat plugin for Ollama with its LiteRT fallback', async () => {
    generateLiteRtResponse.mockResolvedValue({ response: 'Ollama reply' });
    const service = new LiteRtChatService();

    await expect(service.generateResponse('Say hello', 'sunny')).resolves.toBe('Ollama reply');

    expect(generateLiteRtResponse).toHaveBeenCalledWith({
      prompt: 'Say hello',
      profileId: 'sunny',
    });
  });

  it('requires the Android plugin', async () => {
    getPlatform.mockReturnValue('web');
    const service = new LiteRtChatService();

    await expect(service.generateResponse('Say hello', 'sunny')).rejects.toThrow(
      'Ollama chat is available only in the Android app.',
    );
    expect(generateLiteRtResponse).not.toHaveBeenCalled();
  });
});
