import personalityData from '../../ai-personalities.json';

export interface AiPersonality {
  name: string;
  description: string;
}

export function getAiPersonalities(data: unknown = personalityData): AiPersonality[] {
  if (data === null || typeof data !== 'object' || Array.isArray(data)) {
    return [];
  }

  return Object.entries(data)
    .filter(([key]) => key.endsWith('_profile') && key.length > '_profile'.length)
    .map(([key, value]) => ({
      name: key.slice(0, -'_profile'.length),
      description: typeof value === 'string' ? value : (JSON.stringify(value) ?? String(value)),
    }));
}

export function getAiPersonality(name: string, data: unknown = personalityData): string | null {
  return getAiPersonalities(data).find((personality) => personality.name === name)?.description ?? null;
}
