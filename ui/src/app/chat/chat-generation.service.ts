import { Injectable } from '@angular/core';
import { getBackendOrigin } from '../backend-url';

@Injectable({ providedIn: 'root' })
export class ChatGenerationService {
  async generateResponse(prompt: string): Promise<string> {
    const url = `${getBackendOrigin()}/chat`;
    let response: Response;
    try {
      response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt }),
      });
    } catch (error) {
      const detail = error instanceof Error ? ` (${error.message})` : '';
      throw new Error(`Unable to reach the chat backend at ${url}.${detail}`);
    }

    const data: unknown = await response.json();
    if (!response.ok) {
      const message =
        isRecord(data) && typeof data['error'] === 'string'
          ? data['error']
          : `Backend returned HTTP ${response.status}.`;
      throw new Error(message);
    }
    if (!isRecord(data) || typeof data['reply'] !== 'string') {
      throw new Error('Backend returned an invalid chat response.');
    }

    return data['reply'];
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}
