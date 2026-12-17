import { Component, OnInit, computed, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { ContactsDatabase } from '../../contacts/contacts-database';

const DATABASE_URL = 'https://social-vibes-5baa3-default-rtdb.firebaseio.com/';

@Component({
  imports: [RouterLink],
  selector: 'app-profile-details',
  styleUrl: './profile-details.scss',
  templateUrl: './profile-details.html',
})
export class ProfileDetails implements OnInit {
  readonly profileValue = signal('');
  readonly profileId = signal<string | null>(null);
  readonly backLink = signal('/profile');
  readonly backLabel = signal('Back to profiles');
  readonly profileInitial = computed(() => this.profileId()?.slice(0, 1).toUpperCase() ?? '');
  readonly addedToContacts = computed(() => {
    const profileId = this.profileId();
    return profileId !== null && this.contactsDatabase.has(profileId);
  });
  readonly contactsReady = signal(false);
  readonly addingToContacts = signal(false);
  readonly contactsError = signal<string | null>(null);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);

  constructor(
    private readonly route: ActivatedRoute,
    private readonly contactsDatabase: ContactsDatabase,
  ) {}

  async ngOnInit(): Promise<void> {
    void this.loadContacts();

    const profileId = this.route.snapshot.paramMap.get('profileId');
    if (this.route.snapshot.queryParamMap.get('from') === 'contacts') {
      this.backLink.set('/contacts');
      this.backLabel.set('Back to contacts');
    }
    if (!profileId) {
      this.error.set('No profile was selected.');
      this.loading.set(false);
      return;
    }
    this.profileId.set(profileId);

    try {
      const key = encodeURIComponent(`${profileId}_profile`);
      const response = await fetch(`${DATABASE_URL}${key}.json`);
      if (!response.ok) {
        throw new Error(`Firebase returned HTTP ${response.status}`);
      }

      const value: unknown = await response.json();
      const text = typeof value === 'string' ? value : (JSON.stringify(value) ?? String(value));
      this.profileValue.set(text.replace(/\byou are\b/gi, "I'm").replace(/\byou\b/gi, 'I'));
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : 'Unable to load this profile.');
    } finally {
      this.loading.set(false);
    }
  }

  async addToContacts(): Promise<void> {
    const profileId = this.profileId();
    if (!profileId || !this.contactsReady() || this.addedToContacts() || this.addingToContacts()) {
      return;
    }

    this.addingToContacts.set(true);
    this.contactsError.set(null);
    try {
      await this.contactsDatabase.add(profileId);
    } catch (error) {
      this.contactsError.set(
        error instanceof Error ? error.message : 'Unable to save this contact.',
      );
    } finally {
      this.addingToContacts.set(false);
    }
  }

  private async loadContacts(): Promise<void> {
    try {
      await this.contactsDatabase.initialize();
      this.contactsReady.set(true);
    } catch (error) {
      this.contactsError.set(error instanceof Error ? error.message : 'Unable to load contacts.');
    }
  }
}
