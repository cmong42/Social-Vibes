import { Injectable } from '@angular/core';
import { Capacitor, registerPlugin } from '@capacitor/core';

interface LiteRtChatPlugin {
  generateResponse(options: { profileId: string; prompt: string }): Promise<{ response: string }>;
}

const liteRtChat = registerPlugin<LiteRtChatPlugin>('LiteRtChat');

@Injectable({ providedIn: 'root' })
export class LiteRtChatService {
  async generateResponse(prompt: string, profileId: string): Promise<string> {
    if (Capacitor.getPlatform() !== 'android') {
      throw new Error('Ollama chat is available only in the Android app.');
    }

    const result = await liteRtChat.generateResponse({ prompt, profileId });
    if (!result.response.trim()) {
      throw new Error('Ollama and LiteRT returned an empty response.');
    }

    return result.response;
  }
}
