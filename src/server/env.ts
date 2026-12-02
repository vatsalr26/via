import { z } from 'zod';

// Server-only configuration. Never import this from client components.
const Env = z.object({
  DIGITRANSIT_KEY: z.string().trim().min(1).optional(),
  LOG_LEVEL: z.enum(['debug', 'info', 'warn', 'error']).default('info'),
});

let cached: z.infer<typeof Env> | undefined;

export function env() {
  cached ??= Env.parse({
    DIGITRANSIT_KEY: process.env.DIGITRANSIT_KEY || undefined,
    LOG_LEVEL: process.env.LOG_LEVEL || undefined,
  });
  return cached;
}

/** For tests only. */
export function resetEnvForTests() {
  cached = undefined;
}
