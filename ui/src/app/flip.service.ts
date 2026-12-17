import { Injectable, Component } from '@angular/core';
import { signal } from '@angular/core';

@Injectable({providedIn: 'root'})
export class FlipService {
  /**
   * Signal representing whether the card is flipped.
   * The front side is false, back side is true.
   */
  flipped = signal(false);

  /**
   * Update the flipped state.
   */
  setFlipped(value: boolean) {
    this.flipped.set(value);
  }
}
