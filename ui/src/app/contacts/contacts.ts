import { CommonModule } from '@angular/common';
import { Component, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ContactsDatabase } from './contacts-database';

@Component({
  imports: [CommonModule, FormsModule, RouterLink],
  selector: 'app-contacts',
  styleUrl: './contacts.scss',
  templateUrl: './contacts.html',
})
export class Contacts implements OnInit {
  searchQuery = '';
  readonly contacts = signal<string[]>([]);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly deleteError = signal<string | null>(null);
  readonly deletingContact = signal<string | null>(null);
  readonly openMenu = signal<string | null>(null);

  constructor(private readonly contactsDatabase: ContactsDatabase) {}

  async ngOnInit(): Promise<void> {
    try {
      await this.contactsDatabase.initialize();
      this.contacts.set(this.contactsDatabase.all());
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : 'Unable to load contacts.');
    } finally {
      this.loading.set(false);
    }
  }

  get filteredContacts(): string[] {
    const query = this.searchQuery.trim().toLocaleLowerCase();
    return this.contacts().filter((name) => name.toLocaleLowerCase().includes(query));
  }

  toggleContactMenu(name: string): void {
    this.openMenu.set(this.openMenu() === name ? null : name);
  }

  async removeContact(name: string): Promise<void> {
    this.openMenu.set(null);
    if (this.deletingContact() || !window.confirm(`Remove ${name} from your contacts?`)) {
      return;
    }

    this.deletingContact.set(name);
    this.deleteError.set(null);
    try {
      await this.contactsDatabase.remove(name);
      this.contacts.set(this.contactsDatabase.all());
    } catch (error) {
      this.deleteError.set(
        error instanceof Error ? error.message : 'Unable to remove this contact.',
      );
    } finally {
      this.deletingContact.set(null);
    }
  }
}
