vi.mock('@capacitor/preferences', () => ({
  Preferences: { get: vi.fn(), set: vi.fn() },
}));

import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Preferences } from '@capacitor/preferences';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ContactsDatabase } from '../../contacts/contacts-database';
import { ProfileDetails } from './profile-details';

describe('ProfileDetails', () => {
  let component: ProfileDetails;
  let fixture: ComponentFixture<ProfileDetails>;
  let fetchSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(async () => {
    vi.spyOn(Preferences, 'get').mockResolvedValue({ value: null });
    vi.spyOn(Preferences, 'set').mockResolvedValue();

    await TestBed.configureTestingModule({
      imports: [ProfileDetails],
      providers: [
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              paramMap: { get: () => 'sunny' },
              queryParamMap: { get: () => 'contacts' },
            },
          },
        },
      ],
    }).compileComponents();

    fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(
        new Response(JSON.stringify('You are a kind person. You make friends wherever you go.'), {
          status: 200,
        }),
      );
    fixture = TestBed.createComponent(ProfileDetails);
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

  it('loads the selected profile and rewrites it in first person', () => {
    expect(fetchSpy).not.toHaveBeenCalledWith(
      expect.stringContaining('sunny_profile'),
    );
    expect(fixture.nativeElement.querySelector('.profile-picture')?.textContent).toContain('S');
    expect(fixture.nativeElement.textContent).toContain(
      "Hey! I'm Sunny",
    );
  });

  it('provides a back link to contacts when opened from the contact list', () => {
    const backLink = fixture.nativeElement.querySelector('.back-button') as HTMLAnchorElement;

    expect(backLink.getAttribute('href')).toBe('/contacts');
    expect(backLink.textContent).toContain('Back to contacts');
  });

  it('adds the profile to contacts and disables Add', async () => {
    const addButton = fixture.nativeElement.querySelector('button') as HTMLButtonElement;
    await vi.waitFor(() => expect(component.contactsReady()).toBe(true));
    fixture.detectChanges();
    expect(addButton.disabled).toBe(false);

    addButton.click();
    await vi.waitFor(() => expect(component.addedToContacts()).toBe(true));
    fixture.detectChanges();

    expect(TestBed.inject(ContactsDatabase).has('sunny')).toBe(true);
    expect(addButton.disabled).toBe(true);
  });
});
