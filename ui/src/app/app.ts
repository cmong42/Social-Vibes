import { Component } from '@angular/core';
import { RouterLink, RouterOutlet, Router } from '@angular/router';

@Component({
  imports: [RouterOutlet, RouterLink],
  selector: 'app-root',
  styleUrl: './app.scss',
  templateUrl: './app.html',
})
export class App {
  constructor(private readonly router: Router) {}

  isHome(): boolean {
    return this.router.url === '/';
  }

  backLink(): string {
    return this.router.url.startsWith('/profile/') ? '/profile' : '/';
  }
}
