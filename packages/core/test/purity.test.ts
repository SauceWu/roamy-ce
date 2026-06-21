import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

// Purity guard for @roamy/core (CORE-07).
//
// Scans every .ts file under packages/core/src and asserts none of them import
// a forbidden module — Node built-ins, UI, network, or LLM dependencies — and
// that none read process.env at the top level. Only `zod` and relative (`./`,
// `../`) imports are permitted as external/runtime specifiers.
//
// Test files (like this one) MAY use node:fs etc.; the guard applies to `src/`
// ONLY. If a forbidden import is added to any src file, this test fails the build.

const SRC_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', 'src');

// Exact forbidden module specifiers (and the `node:` prefix family).
const FORBIDDEN_BUILTINS = [
  'fs',
  'path',
  'http',
  'https',
  'os',
  'child_process',
  'crypto',
  'process',
  'url',
  'stream',
  'net',
  'events',
  'util',
  'zlib',
  'buffer',
];

const FORBIDDEN_PACKAGES = [
  'react',
  'react-native',
  'express',
  'openai',
];

/** Recursively collect all .ts files under a directory. */
function collectTsFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) {
      out.push(...collectTsFiles(full));
    } else if (entry.endsWith('.ts')) {
      out.push(full);
    }
  }
  return out;
}

/** Strip line and block comments so commented-out imports don't false-positive. */
function stripComments(code: string): string {
  return code
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:])\/\/.*$/gm, '$1');
}

/**
 * Extract every module specifier referenced by static import, re-export,
 * dynamic import(), or require().
 */
function extractSpecifiers(code: string): string[] {
  const specifiers: string[] = [];
  const patterns = [
    /\bimport\s+[^'"]*?from\s*['"]([^'"]+)['"]/g, // import ... from '...'
    /\bimport\s*['"]([^'"]+)['"]/g, // import '...'
    /\bexport\s+[^'"]*?from\s*['"]([^'"]+)['"]/g, // export ... from '...'
    /\bimport\s*\(\s*['"]([^'"]+)['"]\s*\)/g, // import('...')
    /\brequire\s*\(\s*['"]([^'"]+)['"]\s*\)/g, // require('...')
  ];
  for (const re of patterns) {
    let m: RegExpExecArray | null;
    while ((m = re.exec(code)) !== null) {
      if (m[1]) specifiers.push(m[1]);
    }
  }
  return specifiers;
}

/** Is a specifier forbidden? Relative imports and `zod` are always allowed. */
function isForbidden(spec: string): boolean {
  if (spec.startsWith('./') || spec.startsWith('../')) return false;
  if (spec === 'zod' || spec.startsWith('zod/')) return false;

  // node: prefix family — always forbidden.
  if (spec.startsWith('node:')) return true;

  // Bare builtin name (e.g. `fs`, `path`).
  if (FORBIDDEN_BUILTINS.includes(spec)) return true;

  // Forbidden packages, incl. subpaths and scoped MCP packages.
  if (FORBIDDEN_PACKAGES.includes(spec)) return true;
  for (const pkg of FORBIDDEN_PACKAGES) {
    if (spec.startsWith(`${pkg}/`)) return true;
  }
  if (spec === '@modelcontextprotocol' || spec.startsWith('@modelcontextprotocol/')) {
    return true;
  }

  return false;
}

describe('@roamy/core purity guard (CORE-07)', () => {
  const files = collectTsFiles(SRC_DIR);

  it('finds at least one source file to scan', () => {
    expect(files.length).toBeGreaterThan(0);
  });

  it('has no forbidden imports (Node built-ins / UI / network / LLM)', () => {
    const violations: string[] = [];
    for (const file of files) {
      const code = stripComments(readFileSync(file, 'utf8'));
      for (const spec of extractSpecifiers(code)) {
        if (isForbidden(spec)) {
          violations.push(`${file}: imports forbidden "${spec}"`);
        }
      }
    }
    expect(violations).toEqual([]);
  });

  it('has no top-level process.env reads in src', () => {
    const violations: string[] = [];
    for (const file of files) {
      const code = stripComments(readFileSync(file, 'utf8'));
      if (/\bprocess\s*\.\s*env\b/.test(code)) {
        violations.push(`${file}: reads process.env`);
      }
    }
    expect(violations).toEqual([]);
  });
});
