import { Component, OnDestroy, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';

interface DiscoverProfile {
  name: string;
  description: string;
}

const PROFILE_DATABASE_URL = 'https://social-vibes-5baa3-default-rtdb.firebaseio.com/.json';
const SEARCH_DELAY_MS = 400;

@Component({
  imports: [FormsModule, RouterLink],
  selector: 'app-discover',
  styleUrl: './discover.scss',
  templateUrl: './discover.html',
})
export class Discover implements OnInit, OnDestroy {
  query = '';
  readonly profiles = signal<DiscoverProfile[]>([]);
  readonly results = signal<DiscoverProfile[]>([]);
  readonly loadingProfiles = signal(true);
  readonly searching = signal(false);
  readonly hasSearched = signal(false);
  readonly profileError = signal<string | null>(null);
  private searchVersion = 0;
  private searchTimer?: ReturnType<typeof setTimeout>;

  async ngOnInit(): Promise<void> {
    try {
      const response = await fetch(PROFILE_DATABASE_URL);
      if (!response.ok) {
        throw new Error(`Firebase returned HTTP ${response.status}`);
      }

      this.profiles.set(this.parseProfiles(await response.json()));
    } catch (error) {
      this.profileError.set(error instanceof Error ? error.message : 'Unable to load profiles.');
    } finally {
      this.loadingProfiles.set(false);
      if (this.query.trim() && !this.profileError()) {
        this.onQueryChange(this.query);
      }
    }
  }

  ngOnDestroy(): void {
    this.searchVersion++;
    if (this.searchTimer) {
      clearTimeout(this.searchTimer);
    }
  }

  onQueryChange(query: string): void {
    this.query = query;
    const version = ++this.searchVersion;
    if (this.searchTimer) {
      clearTimeout(this.searchTimer);
    }

    this.results.set([]);
    this.searching.set(false);
    this.hasSearched.set(false);

    if (!query.trim() || this.profileError()) {
      return;
    }

    this.searchTimer = setTimeout(() => {
      if (!this.loadingProfiles()) {
        this.searchProfiles(query.trim(), version);
      }
    }, SEARCH_DELAY_MS);
  }

  private searchProfiles(query: string, version: number): void {
    if (version !== this.searchVersion) {
      return;
    }

    this.searching.set(true);
    const keyword = query.toLowerCase();
    this.results.set(
      this.profiles().filter((profile) => profile.description.toLowerCase().includes(keyword)),
    );
    this.hasSearched.set(true);
    this.searching.set(false);
  }

  private parseProfiles(data: unknown): DiscoverProfile[] {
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
}
