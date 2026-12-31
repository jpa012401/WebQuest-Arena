import { afterEach, expect, test, vi } from 'vitest';

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

test('a setting left empty counts as not set', async () => {
  for (const name of ['PORT', 'DB_PATH', 'HOST_PIN', 'PUBLIC_URL']) vi.stubEnv(name, '');
  const { config } = await import('./config.ts');
  expect(config).toMatchObject({ port: 3000, dbPath: 'data/webquest.db', publicUrl: undefined });
});
