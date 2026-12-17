vi.mock('@capacitor/preferences', () => ({
  Preferences: { get: vi.fn(), set: vi.fn() },
}));

import { Preferences } from '@capacitor/preferences';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ContactsDatabase } from './contacts-database';

describe('ContactsDatabase', () => {
  beforeEach(() => {
    vi.spyOn(Preferences, 'get').mockResolvedValue({ value: null });
    vi.spyOn(Preferences, 'set').mockResolvedValue();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('loads contacts saved by a previous app session', async () => {
    vi.mocked(Preferences.get).mockResolvedValue({
      value: JSON.stringify(['sunny', 'billie']),
    });
    const database = new ContactsDatabase();

    await database.initialize();

    expect(database.all()).toEqual(['sunny', 'billie']);
  });

  it('persists each added contact only once', async () => {
    const database = new ContactsDatabase();
    await database.initialize();

    await database.add('sunny');
    await database.add('sunny');

    expect(Preferences.set).toHaveBeenCalledTimes(1);
    expect(Preferences.set).toHaveBeenCalledWith({
      key: 'social-vibes.contacts',
      value: '["sunny"]',
    });
  });

  it('removes and persists a saved contact', async () => {
    vi.mocked(Preferences.get).mockResolvedValue({
      value: JSON.stringify(['sunny', 'billie']),
    });
    const database = new ContactsDatabase();
    await database.initialize();

    await database.remove('sunny');

    expect(database.all()).toEqual(['billie']);
    expect(Preferences.set).toHaveBeenCalledWith({
      key: 'social-vibes.contacts',
      value: '["billie"]',
    });
  });
});
