import { describe, expect, it } from 'vitest';
import { isPushEndpoint } from './push-endpoint';

describe('isPushEndpoint', () => {
  it.each(['https://fcm.googleapis.com/fcm/send/abc', 'https://updates.push.services.mozilla.com/wpush/v2/a', 'https://web.push.apple.com/Q', 'https://wns2-par02p.notify.windows.com/w/?token=a'])('accepte %s', (u) =>
    expect(isPushEndpoint(u)).toBe(true));
  it.each(['http://fcm.googleapis.com/a', 'https://127.0.0.1/a', 'https://localhost:3110/', 'https://fcm.googleapis.com.mal.test/', 'https://fcm.googleapis.com:8443/', 'https://a@fcm.googleapis.com/', 'pas une adresse'])('refuse %s', (u) =>
    expect(isPushEndpoint(u)).toBe(false));
});
