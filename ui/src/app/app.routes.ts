import { Routes } from '@angular/router';
import { BulletinBoard } from './bulletin-board/bulletin-board';
import { Chat } from './chat/chat';
import { Contacts } from './contacts/contacts';
import { Discover } from './discover/discover';
import { Menu } from './menu/menu';
import { Profile } from './profile/profile';
import { ProfileDetails } from './profile/profile-details/profile-details';
import { Settings } from './settings/settings';

export const routes: Routes = [
  { path: '', component: Menu, pathMatch: 'full' },
  { path: 'contacts', component: Contacts },
  { path: 'discover', component: Discover },
  { path: 'bulletin-board', component: BulletinBoard },
  { path: 'chat', component: Chat },
  { path: 'profile/:profileId', component: ProfileDetails },
  { path: 'profile', component: Profile },
  { path: 'settings', component: Settings },
  { path: '**', redirectTo: '' },
];
