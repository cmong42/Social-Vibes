import { Component, OnDestroy, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { getAiPersonalities, type AiPersonality } from '../ai-personalities';

const SEARCH_DELAY_MS = 400;

@Component({
  imports: [FormsModule, RouterLink],
  selector: 'app-discover',
  styleUrl: './discover.scss',
  templateUrl: './discover.html',
})
export class Discover implements OnInit, OnDestroy {
  query = '';
  readonly profiles = signal<AiPersonality[]>([]);
  readonly results = signal<AiPersonality[]>([]);
  readonly loadingProfiles = signal(true);
  readonly searching = signal(false);
  readonly hasSearched = signal(false);
  readonly profileError = signal<string | null>(null);
  private searchVersion = 0;
  private searchTimer?: ReturnType<typeof setTimeout>;

  async ngOnInit(): Promise<void> {
    try {
      this.profiles.set(getAiPersonalities());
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

}
