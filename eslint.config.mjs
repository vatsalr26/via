import { defineConfig, globalIgnores } from 'eslint/config';
import nextVitals from 'eslint-config-next/core-web-vitals';
import nextTs from 'eslint-config-next/typescript';

export default defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    rules: {
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_', destructuredArrayIgnorePattern: '^_' }],
      '@typescript-eslint/no-explicit-any': 'warn',
      'no-console': ['warn', { allow: ['warn', 'error'] }],
    },
  },
  { files: ['src/server/log.ts', 'scripts/**', 'tests/**'], rules: { 'no-console': 'off' } },
  globalIgnores(['.next/**', 'node_modules/**', 'public/sw.js', 'src/providers/digitransit/graphql-env.d.ts', 'next-env.d.ts', 'playwright-report/**', 'test-results/**', 'docs/**']),
]);
