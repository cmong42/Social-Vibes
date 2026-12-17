import { Component, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { getAiPersonalities } from '../ai-personalities';

interface ProfileEntry {
  name: string;
}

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
      this.profiles.set(getAiPersonalities().map(({ name }) => ({ name })));
    } catch (error) {
      this.error.set(
        error instanceof Error ? error.message : 'Unable to load profiles.',
      );
    } finally {
      this.loading.set(false);
    }
  }

}
