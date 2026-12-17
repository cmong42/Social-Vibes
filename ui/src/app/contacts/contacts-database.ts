import { Injectable, signal } from '@angular/core';
import { Preferences } from '@capacitor/preferences';

const CONTACTS_KEY = 'social-vibes.contacts';

@Injectable({ providedIn: 'root' })
export class ContactsDatabase {
  private readonly names = signal<ReadonlySet<string>>(new Set());
  private initialization: Promise<void> | null = null;
  private pendingWrite: Promise<void> = Promise.resolve();

  has(name: string): boolean {
    return this.names().has(name);
  }

  initialize(): Promise<void> {
    this.initialization ??= this.load();
    return this.initialization;
  }

  async add(name: string): Promise<void> {
    await this.initialize();

    const operation = this.pendingWrite.catch(() => undefined).then(async () => {
      if (this.has(name)) {
        return;
      }

      const updatedNames = new Set(this.names());
      updatedNames.add(name);
      await Preferences.set({
        key: CONTACTS_KEY,
        value: JSON.stringify([...updatedNames]),
      });
      this.names.set(updatedNames);
    });

    this.pendingWrite = operation;
    await operation;
  }

  async remove(name: string): Promise<void> {
    await this.initialize();

    const operation = this.pendingWrite.catch(() => undefined).then(async () => {
      if (!this.has(name)) {
        return;
      }

      const updatedNames = new Set(this.names());
      updatedNames.delete(name);
      await Preferences.set({
        key: CONTACTS_KEY,
        value: JSON.stringify([...updatedNames]),
      });
      this.names.set(updatedNames);
    });

    this.pendingWrite = operation;
    await operation;
  }

  all(): string[] {
    return [...this.names()];
  }

  private async load(): Promise<void> {
    const { value } = await Preferences.get({ key: CONTACTS_KEY });
    if (value === null) {
      return;
    }

    const parsed: unknown = JSON.parse(value);
    if (!Array.isArray(parsed) || parsed.some((name) => typeof name !== 'string')) {
      throw new Error('Saved contacts are in an invalid format.');
    }

    this.names.set(new Set(parsed));
  }
}
