import { describe, expect, it } from 'vitest';
import { getAiPersonalities, getAiPersonality } from './ai-personalities';

describe('AI personalities JSON', () => {
  it('loads only keys ending in _profile', () => {
    const personalities = getAiPersonalities({
      sunny_profile: 'Sunny description',
      billie_profile: 'Billie description',
      unrelated: 'Ignore me',
    });

    expect(personalities).toEqual([
      { name: 'sunny', description: 'Sunny description' },
      { name: 'billie', description: 'Billie description' },
    ]);
  });

  it('gets a named personality and rejects unknown names', () => {
    expect(getAiPersonality('sunny')).toContain('Sunny');
    expect(getAiPersonality('not-a-personality')).toBeNull();
  });
});
