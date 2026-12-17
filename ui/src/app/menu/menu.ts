import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { FlipService } from '../flip.service';

@Component({
  imports: [RouterLink],
  selector: 'app-menu',
  styleUrl: './menu.scss',
  templateUrl: './menu.html',
})
export class Menu {
  readonly menuItems = [
    { title: 'Chat', link: '/chat' },
    { title: 'Contacts', link: '/contacts' },
    { title: 'Discover', link: '/discover' },
    { title: 'Bulletin Board', link: '/bulletin-board' },
    { title: 'Settings', link: '/settings' },
  ];

  constructor(public readonly flipService: FlipService) {}

  dayAndDate(): string {
    return new Date().toLocaleDateString(undefined, {
      weekday: 'long',
      month: 'long',
      day: 'numeric',
      year: 'numeric',
    });
  }
}
