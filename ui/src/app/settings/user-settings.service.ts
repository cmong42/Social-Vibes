import { Injectable, signal } from '@angular/core';
import { Preferences } from '@capacitor/preferences';
import { FirebasePersistenceService, type UserProfile } from '../firebase-persistence.service';

const USER_ID_KEY = 'social-vibes.user-id';

@Injectable({ providedIn: 'root' })
export class UserSettingsService {
  readonly profile = signal<UserProfile | null>(null);
  private loadingProfile: Promise<UserProfile> | null = null;

  constructor(private readonly firebasePersistence: FirebasePersistenceService) {}

  loadProfile(): Promise<UserProfile> {
    const currentProfile = this.profile();
    if (currentProfile) {
      return Promise.resolve(currentProfile);
    }

    this.loadingProfile ??= this.fetchProfile();
    return this.loadingProfile.finally(() => {
      this.loadingProfile = null;
    });
  }

  async saveProfile(profile: Omit<UserProfile, 'id'>): Promise<UserProfile> {
    const id = await this.getOrCreateUserId();
    const savedProfile = { ...profile, id };
    await this.firebasePersistence.saveUserProfile(savedProfile);
    this.profile.set(savedProfile);
    return savedProfile;
  }

  private async fetchProfile(): Promise<UserProfile> {
    const id = await this.getOrCreateUserId();
    const profile = await this.firebasePersistence.loadUserProfile(id);
    const loadedProfile = profile ?? {
      id,
      name: '',
      description: '',
      photo: null,
      initials: '',
    };
    this.profile.set(loadedProfile);
    return loadedProfile;
  }

  private async getOrCreateUserId(): Promise<string> {
    const { value } = await Preferences.get({ key: USER_ID_KEY });
    if (value) {
      return value;
    }
    if (!globalThis.crypto?.randomUUID) {
      throw new Error('Secure user identification is not available on this device.');
    }

    const id = globalThis.crypto.randomUUID();
    await Preferences.set({ key: USER_ID_KEY, value: id });
    return id;
  }
}
