import { defineConfig } from 'vitest/config';

// node:sqlite is a Node built-in (>=24), but `module.builtinModules` lists it
// ONLY in its `node:`-prefixed form. Vite strips the `node:` prefix and then
// checks the unprefixed name (`sqlite`) against its builtin set → not found →
// it tries (and fails) to bundle it. This plugin force-externalizes the
// `node:sqlite` specifier so the real runtime module loads.
// (Phase 8 persistence layer — db/client.ts.)
const SQLITE_VIRTUAL = '\0roamy:node-sqlite';
const externalizeNodeSqlite = {
  name: 'roamy-externalize-node-sqlite',
  enforce: 'pre' as const,
  resolveId(id: string) {
    if (id === 'node:sqlite' || id === 'sqlite') {
      return SQLITE_VIRTUAL;
    }
    return null;
  },
  load(id: string) {
    if (id === SQLITE_VIRTUAL) {
      // Re-export the real Node built-in at runtime via createRequire so Vite's
      // transform pipeline never tries to bundle `node:sqlite` itself.
      return [
        "import { createRequire } from 'node:module';",
        "const require = createRequire(import.meta.url);",
        "const mod = require('node:sqlite');",
        "export const DatabaseSync = mod.DatabaseSync;",
        "export const StatementSync = mod.StatementSync;",
        "export default mod;",
      ].join('\n');
    }
    return null;
  },
};

export default defineConfig({
  plugins: [externalizeNodeSqlite],
  test: {
    environment: 'node',
    include: [
      'packages/**/test/**/*.test.ts',
      'packages/**/src/**/*.test.ts',
      'apps/**/test/**/*.test.ts',
      'apps/**/src/**/*.test.ts',
    ],
  },
});
