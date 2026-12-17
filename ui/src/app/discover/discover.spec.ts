import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Discover } from './discover';

describe('Discover', () => {
  let component: Discover;
  let fixture: ComponentFixture<Discover>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Discover],
      providers: [provideRouter([])],
    }).compileComponents();

    fixture = TestBed.createComponent(Discover);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('matches profile descriptions case-insensitively from the JSON file', async () => {
    component.onQueryChange('KIND');
    await vi.waitFor(() => expect(component.hasSearched()).toBe(true));
    fixture.detectChanges();

    expect(component.results().map((profile) => profile.name)).toEqual(['sunny']);
    expect(fixture.nativeElement.textContent).toContain('sunny');
    expect(fixture.nativeElement.textContent).not.toContain('billie');
  });

  it('searches descriptions only, not profile names or semantic synonyms', async () => {
    component.onQueryChange('billie');
    await vi.waitFor(() => expect(component.hasSearched()).toBe(true));
    expect(component.results().map((profile) => profile.name)).toEqual(['billie']);

    component.onQueryChange('goth');
    await vi.waitFor(() => expect(component.hasSearched()).toBe(true));
    expect(component.results().map((profile) => profile.name)).toEqual(['billie']);
  });
});
