import { Capacitor } from '@capacitor/core';

const NATIVE_BACKEND_ORIGIN = 'http://100.112.113.39:3000';

export function getBackendOrigin(): string {
  const platform = Capacitor.getPlatform();
  if (platform !== 'web') {
    return NATIVE_BACKEND_ORIGIN;
  }

  const location = globalThis.location;
  return `${location?.protocol ?? 'http:'}//${location?.hostname || 'localhost'}:3000`;
}
