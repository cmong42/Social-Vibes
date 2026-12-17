import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Profile } from './profile';

describe('Profile', () => {
  let component: Profile;
  let fixture: ComponentFixture<Profile>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Profile],
      providers: [provideRouter([])],
    }).compileComponents();

    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({
          billie_profile: 'A gloomy profile.',
          misc_settings: 'Not a profile.',
          sunny_profile: 'A friendly profile.',
        }),
        { status: 200 },
      ),
    );

    fixture = TestBed.createComponent(Profile);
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

  it('reads only Firebase keys ending in _profile', () => {
    const text = fixture.nativeElement.textContent;

    expect(text).toContain('billie');
    expect(text).toContain('sunny');
    expect(text).not.toContain('_profile');
    expect(text).not.toContain('A gloomy profile.');
    expect(text).not.toContain('misc_settings');
    expect(
      fixture.nativeElement.querySelector('.profile-avatar')?.textContent,
    ).toContain('B');
  });
});
