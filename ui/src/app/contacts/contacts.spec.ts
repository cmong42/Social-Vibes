vi.mock('@capacitor/preferences', () => ({
  Preferences: { get: vi.fn(), set: vi.fn() },
}));

import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Preferences } from '@capacitor/preferences';
import { provideRouter } from '@angular/router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Contacts } from './contacts';

describe('Contacts', () => {
  let component: Contacts;
  let fixture: ComponentFixture<Contacts>;

  beforeEach(async () => {
    vi.spyOn(Preferences, 'get').mockResolvedValue({
      value: JSON.stringify(['sunny']),
    });

    await TestBed.configureTestingModule({
      imports: [Contacts],
      providers: [provideRouter([])],
    }).compileComponents();

    fixture = TestBed.createComponent(Contacts);
    component = fixture.componentInstance;
    fixture.detectChanges();
    await vi.waitFor(() => expect(component.loading()).toBe(false));
    fixture.detectChanges();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('displays saved contacts loaded from persistent storage', () => {
    expect(fixture.nativeElement.textContent).toContain('sunny');
  });

  it('links each contact to its profile with a return path to contacts', () => {
    const profileLink = fixture.nativeElement.querySelector('.contact-link') as HTMLAnchorElement;

    expect(profileLink.getAttribute('href')).toBe('/profile/sunny?from=contacts');
  });

  it('removes a contact only after confirmation', async () => {
    const confirmSpy = vi
      .spyOn(window, 'confirm')
      .mockReturnValueOnce(false)
      .mockReturnValueOnce(true);
    const menuTrigger = fixture.nativeElement.querySelector('.menu-trigger') as HTMLButtonElement;

    menuTrigger.click();
    fixture.detectChanges();
    const removeButton = fixture.nativeElement.querySelector(
      '.remove-contact',
    ) as HTMLButtonElement;
    removeButton.click();
    expect(component.contacts()).toEqual(['sunny']);

    menuTrigger.click();
    fixture.detectChanges();
    fixture.nativeElement.querySelector('.remove-contact').click();
    await vi.waitFor(() => expect(component.contacts()).toEqual([]));
    fixture.detectChanges();

    expect(confirmSpy).toHaveBeenCalledTimes(2);
    expect(fixture.nativeElement.textContent).toContain('Your circle is empty for now.');
  });
});
