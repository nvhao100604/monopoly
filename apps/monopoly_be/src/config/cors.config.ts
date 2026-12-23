import { CorsOptions } from '@nestjs/common/interfaces/external/cors-options.interface';

export const DEFAULT_ALLOWED_ORIGINS = [
  'https://monopolyfe.vercel.app',
  'http://localhost:8080',
  'http://localhost:3000',
  'http://127.0.0.1:8080',
  'http://127.0.0.1:3000',
] as const;

export function normalizeOrigin(origin: string): string {
  return origin.trim().replace(/\/+$/, '');
}

export function getAllowedOrigins(
  envOrigins: string | undefined = process.env.CORS_ORIGINS,
): Set<string> {
  const extra = (envOrigins ?? '')
    .split(',')
    .map(normalizeOrigin)
    .filter(Boolean);

  return new Set([...DEFAULT_ALLOWED_ORIGINS.map(normalizeOrigin), ...extra]);
}

export function isOriginAllowed(
  requestOrigin: string | undefined,
  envOrigins: string | undefined = process.env.CORS_ORIGINS,
): boolean {
  if (!requestOrigin) return true;
  const normalized = normalizeOrigin(requestOrigin);
  const allowed = getAllowedOrigins(envOrigins);
  return allowed.has('*') || allowed.has(normalized);
}

export const corsOptions: CorsOptions = {
  origin: (
    requestOrigin: string | undefined,
    callback: (err: Error | null, allow?: boolean) => void,
  ) => {
    if (isOriginAllowed(requestOrigin)) {
      callback(null, true);
    } else {
      callback(
        new Error(`Origin ${requestOrigin ?? 'unknown'} not allowed by CORS`),
        false,
      );
    }
  },
  credentials: true,
  methods: ['GET', 'HEAD', 'PUT', 'PATCH', 'POST', 'DELETE', 'OPTIONS'],
};
