// Adds the PAN21 visitor counter to the static HTML pages in public/ (e.g. published blog articles).
// Runs before every build, so newly published pages are covered as well.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const SNIPPET = "<!-- PAN21COUNTER:START -->\n<div style=\"display:flex;justify-content:center;margin:16px 0\"><div id=\"pan21counter\"></div></div>\n<script src=\"https://www.pan21counter.de/c.js?id=1E0C8B\" async></script>\n<!-- PAN21COUNTER:END -->\n";

function htmlFiles(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return htmlFiles(path);
    return entry.name.endsWith('.html') ? [path] : [];
  });
}

let injected = 0;
for (const file of htmlFiles('public')) {
  const html = readFileSync(file, 'utf8');
  if (html.includes('pan21counter.de/c.js')) continue;
  const at = html.lastIndexOf('</body>');
  if (at === -1) continue;
  writeFileSync(file, html.slice(0, at) + SNIPPET + html.slice(at));
  injected += 1;
}
console.log(`inject-pan21counter: added the visitor counter to ${injected} static page(s)`);
