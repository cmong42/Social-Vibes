import { Preferences } from '@capacitor/preferences';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { FirebasePersistenceService } from '../firebase-persistence.service';
import { UserSettingsService } from './user-settings.service';

vi.mock('@capacitor/preferences', () => ({
  Preferences: { get: vi.fn(), set: vi.fn() },
}));

const DATABASE_URL = 'https://social-vibes-5baa3-default-rtdb.firebaseio.com/';

describe('UserSettingsService', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('loads and saves the device user profile in Firebase', async () => {
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(new Response('null', { status: 200 }))
      .mockResolvedValueOnce(new Response(null, { status: 200 }));
    const preferenceGet = vi.mocked(Preferences.get).mockResolvedValue({ value: 'user-1' });
    const preferenceSet = vi.mocked(Preferences.set).mockResolvedValue();
    const service = new UserSettingsService(new FirebasePersistenceService());

    await expect(service.loadProfile()).resolves.toEqual({
      id: 'user-1',
      name: '',
      description: '',
      photo: null,
      initials: '',
    });
    await service.saveProfile({
      name: 'Avery',
      description: 'Enjoys hiking.',
      photo: null,
      initials: 'A',
    });

    expect(preferenceGet).toHaveBeenCalledWith({ key: 'social-vibes.user-id' });
    expect(preferenceSet).not.toHaveBeenCalled();
    expect(fetchSpy).toHaveBeenNthCalledWith(1, `${DATABASE_URL}users/user-1.json`);
    expect(fetchSpy).toHaveBeenNthCalledWith(2, `${DATABASE_URL}users/user-1.json`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Avery',
        description: 'Enjoys hiking.',
        photo: null,
        initials: 'A',
        id: 'user-1',
      }),
    });
    expect(service.profile()?.name).toBe('Avery');
  });
});
