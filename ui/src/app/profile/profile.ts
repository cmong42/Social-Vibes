import { Component, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

interface ProfileEntry {
  name: string;
}

const DATABASE_URL =
  'https://social-vibes-5baa3-default-rtdb.firebaseio.com/.json';

@Component({
  imports: [RouterLink],
  selector: 'app-profile',
  styleUrl: './profile.scss',
  templateUrl: './profile.html',
})
export class Profile implements OnInit {
  readonly profiles = signal<ProfileEntry[]>([]);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);

  async ngOnInit(): Promise<void> {
    try {
      const response = await fetch(DATABASE_URL);
      if (!response.ok) {
        throw new Error(`Firebase returned HTTP ${response.status}`);
      }

      const data: unknown = await response.json();
      this.profiles.set(this.getProfileEntries(data));
    } catch (error) {
      this.error.set(
        error instanceof Error ? error.message : 'Unable to load profiles.',
      );
    } finally {
      this.loading.set(false);
    }
  }

  private getProfileEntries(data: unknown): ProfileEntry[] {
    if (data === null || typeof data !== 'object' || Array.isArray(data)) {
      return [];
    }

    return Object.entries(data)
      .filter(([key]) => key.endsWith('_profile'))
      .map(([key]) => ({ name: key.slice(0, -'_profile'.length) }));
  }
}
