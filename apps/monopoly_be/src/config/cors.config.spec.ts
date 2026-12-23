import {
  getAllowedOrigins,
  isOriginAllowed,
  normalizeOrigin,
} from './cors.config';

describe('cors.config', () => {
  it('normalizes trailing slashes and whitespace', () => {
    expect(normalizeOrigin(' https://monopolyfe.vercel.app/ ')).toBe(
      'https://monopolyfe.vercel.app',
    );
  });

  it('allows https://monopolyfe.vercel.app and localhost origins by default', () => {
    expect(isOriginAllowed('https://monopolyfe.vercel.app', '')).toBe(true);
    expect(isOriginAllowed('https://monopolyfe.vercel.app/', '')).toBe(true);
    expect(isOriginAllowed('http://localhost:8080', '')).toBe(true);
    expect(isOriginAllowed('https://evil.example.com', '')).toBe(false);
  });

  it('merges extra origins from CORS_ORIGINS env var', () => {
    const origins = getAllowedOrigins(
      'https://staging.example.com/, https://preview.vercel.app',
    );
    expect(origins.has('https://staging.example.com')).toBe(true);
    expect(origins.has('https://preview.vercel.app')).toBe(true);
    expect(origins.has('https://monopolyfe.vercel.app')).toBe(true);
  });

  it('allows server-to-server or healthcheck requests with no Origin header', () => {
    expect(isOriginAllowed(undefined, '')).toBe(true);
  });
});
