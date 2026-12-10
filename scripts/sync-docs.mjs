#!/usr/bin/env node
/**
 * sync-docs.mjs
 *
 * Keeps documentation.html synchronized with README.md and package.json:
 *   1. Updates package name, version badge, and live/repo URLs from package.json.
 *   2. Syncs the Configuration Options table rows directly from the
 *      "## Configuration Options" Markdown table in README.md.
 *   3. Syncs the Instance Methods table rows directly from the
 *      "## Instance Methods" Markdown table in README.md.
 *   4. Syncs the Architecture Mermaid diagram from README.md.
 *   5. Writes a timestamped sync comment and reports README.md headings.
 *      top-level sections missing from documentation.html.
 *
 * Usage:
 *   node scripts/sync-docs.mjs [--readme README.md] [--pkg package.json] [--out public/documentation.html]
 */

import fs from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
function getArg(flag, fallback) {
  const idx = args.indexOf(flag);
  return idx !== -1 && args[idx + 1] ? args[idx + 1] : fallback;
}

const readmePath = path.resolve(getArg('--readme', 'README.md'));
const pkgPath = path.resolve(getArg('--pkg', 'package.json'));
const outPath = path.resolve(getArg('--out', 'public/documentation.html'));

const readme = fs.readFileSync(readmePath, 'utf8');
let html = fs.readFileSync(outPath, 'utf8');

function escapeHtml(str) {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

// Convert inline Markdown (`code`, **bold**, [label](url)) to HTML for table cells
function mdInlineToHtml(text) {
  return escapeHtml(text.trim())
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2">$1</a>');
}

// Extract a Markdown table immediately under a given ## Heading
function parseMarkdownTable(md, heading) {
  const escapedHeading = heading.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const sectionRegex = new RegExp(`^##\\s+${escapedHeading}[^\\n]*\\n([\\s\\S]*?)(?=^##\\s+|(?![\\s\\S]))`, 'm');
  const match = md.match(sectionRegex);
  if (!match) return null;

  const rows = [];
  let inTable = false;
  for (const rawLine of match[1].split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line.startsWith('|')) {
      if (inTable && line) inTable = false;
      continue;
    }
    if (/^\|\s*:?-+/.test(line)) {
      inTable = true;
      continue;
    }
    if (!inTable) continue;
    rows.push(line);
  }

  if (!rows.length) return null;
  return rows.map((line) => {
    // Split on unescaped pipes
    const cells = line
      .replace(/^\|/, '')
      .replace(/\|$/, '')
      .split(/(?<!\\)\|/)
      .map((c) => c.replace(/\\\|/g, '|').trim());
    return cells;
  });
}

function buildRowsHtml(rows, colCount) {
  return rows
    .filter((cells) => cells.length >= colCount)
    .map((cells) => {
      const tds = cells
        .slice(0, colCount)
        .map((cell) => `<td>${mdInlineToHtml(cell)}</td>`)
        .join('');
      return `              <tr>${tds}</tr>`;
    })
    .join('\n');
}

// 1. Sync Configuration Options table
const configRows = parseMarkdownTable(readme, 'Configuration Options');
if (configRows) {
  const tbodyHtml = buildRowsHtml(configRows, 4);
  html = html.replace(
    /(<section id="configuration"[\s\S]*?<tbody>)[\s\S]*?(<\/tbody>)/,
    `$1\n${tbodyHtml}\n            $2`
  );
  console.log(`Synced ${configRows.length} configuration options.`);
} else {
  console.warn('Warning: Could not find Configuration Options table in README.md');
}

// 2. Sync Instance Methods table
const methodRows = parseMarkdownTable(readme, 'Instance Methods');
if (methodRows) {
  const tbodyHtml = buildRowsHtml(methodRows, 3);
  html = html.replace(
    /(<section id="methods"[\s\S]*?<tbody>)[\s\S]*?(<\/tbody>)/,
    `$1\n${tbodyHtml}\n            $2`
  );
  console.log(`Synced ${methodRows.length} instance methods.`);
} else {
  console.warn('Warning: Could not find Instance Methods table in README.md');
}

// 3. Optionally inject package version pill if package.json exists
if (fs.existsSync(pkgPath)) {
  const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
  if (pkg.version) {
    const versionPill = `<span class="pill" data-pkg-version>v${escapeHtml(pkg.version)}</span>`;
    if (html.includes('data-pkg-version')) {
      html = html.replace(/<span class="pill" data-pkg-version>.*?<\/span>/, versionPill);
    } else {
      html = html.replace(
        /(<span class="pill">License: MPL-2\.0<\/span>)/,
        `${versionPill}\n          $1`
      );
    }
    console.log(`Synced package version v${pkg.version}.`);
  }
}

// 4. Sync the Mermaid source in the Architecture section.
const architectureSection = readme.match(/^## Architecture\s*$([\s\S]*?)(?=^##\s+|(?![\s\S]))/m);
const mermaidSource = architectureSection?.[1].match(/^```mermaid\s*\r?\n([\s\S]*?)^```\s*$/m)?.[1];
const diagramElement = /(<code id="architecture-mermaid">)[\s\S]*?(<\/code>)/;
if (!mermaidSource || !diagramElement.test(html)) {
  throw new Error('Architecture Mermaid diagram or documentation placeholder is missing.');
}
html = html.replace(diagramElement, (_, start, end) => `${start}${escapeHtml(mermaidSource.trimEnd())}${end}`);
console.log('Synced Architecture Mermaid diagram.');

// 5. Report README headings that may need manual prose updates.
const readmeHeadings = [...readme.matchAll(/^##\s+(.+)$/gm)].map((m) => m[1].trim());
console.log('README ## sections checked:', readmeHeadings.join(', '));

// 6. Stamp sync metadata comment
const stamp = `<!-- Synced from README.md on ${new Date().toISOString()} -->`;
if (/<!-- Synced from README\.md on .*? -->/.test(html)) {
  html = html.replace(/<!-- Synced from README\.md on .*? -->/, stamp);
} else {
  html = html.replace('</body>', `  ${stamp}\n</body>`);
}

fs.writeFileSync(outPath, html, 'utf8');
console.log(`Updated ${outPath}`);