import { CommonModule } from '@angular/common';
import { Component, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { UserSettingsService } from './user-settings.service';

@Component({
  imports: [CommonModule, FormsModule],
  selector: 'app-settings',
  styleUrl: './settings.scss',
  templateUrl: './settings.html',
})
export class Settings implements OnInit {
  readonly loading = signal(true);
  readonly saving = signal(false);
  readonly photo = signal<string | null>(null);
  readonly error = signal<string | null>(null);
  readonly saved = signal(false);
  name = '';
  description = '';

  constructor(private readonly userSettings: UserSettingsService) {}

  async ngOnInit(): Promise<void> {
    try {
      const profile = await this.userSettings.loadProfile();
      this.name = profile.name;
      this.description = profile.description;
      this.photo.set(profile.photo);
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : 'Unable to load your settings.');
    } finally {
      this.loading.set(false);
    }
  }

  async save(): Promise<void> {
    const name = this.name.trim();
    if (!name || this.saving()) {
      return;
    }

    this.saving.set(true);
    this.saved.set(false);
    this.error.set(null);
    try {
      const photo = this.photo();
      const initials = photo ? '' : createInitials(name);
      const profile = await this.userSettings.saveProfile({
        name,
        description: this.description.trim(),
        photo,
        initials,
      });
      this.name = profile.name;
      this.description = profile.description;
      this.saved.set(true);
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : 'Unable to save your settings.');
    } finally {
      this.saving.set(false);
    }
  }

  async selectPhoto(event: Event): Promise<void> {
    const input = event.currentTarget;
    if (!(input instanceof HTMLInputElement)) {
      return;
    }

    const file = input.files?.[0];
    input.value = '';
    if (!file) {
      return;
    }
    if (!file.type.startsWith('image/')) {
      this.error.set('Choose an image file for your profile picture.');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      this.error.set('Choose an image smaller than 10 MB.');
      return;
    }

    this.error.set(null);
    this.saved.set(false);
    try {
      this.photo.set(await resizePhoto(file));
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : 'Unable to read this photo.');
    }
  }

  removePhoto(): void {
    this.photo.set(null);
    this.saved.set(false);
  }

  displayInitials(): string {
    return createInitials(this.name) || '?';
  }
}

function createInitials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length > 1) {
    return words
      .slice(0, 2)
      .map((word) => word[0].toUpperCase())
      .join('');
  }
  return words[0]?.slice(0, 2).toUpperCase() ?? '';
}

async function resizePhoto(file: File): Promise<string> {
  const source = await readFile(file);
  const image = await loadImage(source);
  const scale = Math.min(1, 512 / Math.max(image.naturalWidth, image.naturalHeight));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
  canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
  const context = canvas.getContext('2d');
  if (!context) {
    throw new Error('Unable to prepare this photo for saving.');
  }
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/jpeg', 0.82);
}

function readFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Unable to read this photo.'));
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Unable to read this photo.'));
      }
    };
    reader.readAsDataURL(file);
  });
}

function loadImage(source: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onerror = () => reject(new Error('This image could not be opened.'));
    image.onload = () => resolve(image);
    image.src = source;
  });
}
