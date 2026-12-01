// The panel shows text from the state file, git, gh and health checks: all of it treated as untrusted.
// It must build the DOM as text and never parse strings as HTML or code.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const WEB = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'skills', 'pulga', 'panel', 'web');
const FORBIDDEN = [/\.innerHTML\b/, /\.outerHTML\b/, /insertAdjacentHTML/, /document\.write/, /\beval\s*\(/, /new\s+Function\s*\(/, /DOMParser/, /createContextualFragment/];

test('the panel page never parses strings as HTML or code', async () => {
  for (const file of await fs.readdir(WEB)) {
    if (!file.endsWith('.js')) continue;
    const code = await fs.readFile(path.join(WEB, file), 'utf8');
    for (const pattern of FORBIDDEN) assert.doesNotMatch(code, pattern, `${file} uses ${pattern}`);
  }
});

test('the panel page has no inline scripts, styles or handlers (the CSP would block them)', async () => {
  const html = await fs.readFile(path.join(WEB, 'index.html'), 'utf8');
  assert.doesNotMatch(html, /<script(?![^>]*\bsrc=)[^>]*>/, 'inline <script>');
  assert.doesNotMatch(html, /<style/, 'inline <style>');
  assert.doesNotMatch(html, /\son[a-z]+=/i, 'inline event handler');
  assert.doesNotMatch(html, /\sstyle=/i, 'style attribute');
  const js = await fs.readFile(path.join(WEB, 'app.js'), 'utf8');
  assert.doesNotMatch(js, /setAttribute\(\s*['"]style['"]/, 'style attribute set from code');
});

test('links in the page go through safeUrl', async () => {
  const js = await fs.readFile(path.join(WEB, 'app.js'), 'utf8');
  const hrefs = [...js.matchAll(/href:\s*([^,}]+)/g)].map((m) => m[1].trim());
  for (const h of hrefs) assert.ok(/^['`]#/.test(h) || h === 'href', `unchecked link: href: ${h}`);
});
