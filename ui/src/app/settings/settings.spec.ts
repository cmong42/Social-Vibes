import { ComponentFixture, TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { UserSettingsService } from './user-settings.service';
import { Settings } from './settings';

describe('Settings', () => {
  let component: Settings;
  let fixture: ComponentFixture<Settings>;
  let saveProfile: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    saveProfile = vi.fn().mockImplementation(async (profile) => ({ ...profile, id: 'user-1' }));
    await TestBed.configureTestingModule({
      imports: [Settings],
      providers: [
        {
          provide: UserSettingsService,
          useValue: {
            loadProfile: vi.fn().mockResolvedValue({
              id: 'user-1',
              name: '',
              description: '',
              photo: null,
              initials: '',
            }),
            saveProfile,
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(Settings);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('saves the profile and uses name initials when no photo is selected', async () => {
    component.name = 'Jane Doe';
    component.description = 'I like hiking.';

    await component.save();
    fixture.detectChanges();

    expect(saveProfile).toHaveBeenCalledWith({
      name: 'Jane Doe',
      description: 'I like hiking.',
      photo: null,
      initials: 'JD',
    });
    expect(fixture.nativeElement.querySelector('.profile-picture')?.textContent.trim()).toBe('JD');
  });

  it('offers separate camera and photo library inputs', () => {
    const cameraInput = fixture.nativeElement.querySelector(
      'input[capture="user"]',
    ) as HTMLInputElement;
    const libraryInput = fixture.nativeElement.querySelector(
      'input[type="file"]:not([capture])',
    ) as HTMLInputElement;

    expect(cameraInput).toBeTruthy();
    expect(libraryInput).toBeTruthy();
    expect(cameraInput.accept).toBe('image/*');
    expect(libraryInput.accept).toBe('image/*');
  });
});
