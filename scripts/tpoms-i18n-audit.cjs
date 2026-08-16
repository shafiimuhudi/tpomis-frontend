#!/usr/bin/env node
/*
  TPOMS i18n audit helper.
  Purpose: list likely hardcoded UI strings that should become translation keys.
  It intentionally ignores data-like values, class names, imports, paths and short tokens.
*/
const fs = require('fs');
const path = require('path');

const ROOT = process.cwd();
const TARGETS = ['app', 'components'];
const SKIP_DIRS = new Set(['node_modules', '.next', '.git', 'public', 'map-icons']);
const UI_EXT = new Set(['.tsx', '.ts']);
const IGNORE_PATTERNS = [
  /^use client$/,
  /^use server$/,
  /^#[0-9a-fA-F]{3,8}$/,
  /^https?:\/\//,
  /^\/[^\s]*$/,
  /^@\//,
  /^[A-Z0-9_\-/:.]+$/,
  /^[a-z0-9_\-/:.]+$/,
  /className/,
  /import /,
  /from /,
  /console\./,
  /process\./,
  /localStorage/,
];

const likelyUi = [];

function walk(dir) {
  if (!fs.existsSync(dir)) return;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (SKIP_DIRS.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full);
    if (!entry.isFile()) continue;
    if (!UI_EXT.has(path.extname(entry.name))) continue;
    scanFile(full);
  }
}

function isLikelyUiText(text) {
  const value = text.replace(/\s+/g, ' ').trim();
  if (value.length < 4 || value.length > 120) return false;
  if (!/[A-Za-z]/.test(value)) return false;
  if (IGNORE_PATTERNS.some((pattern) => pattern.test(value))) return false;
  if (/\$\{|=>|\bconst\b|\breturn\b|\bfunction\b|\btype\b|\binterface\b/.test(value)) return false;
  return /[A-Z][a-z]|\s/.test(value);
}

function scanFile(file) {
  const source = fs.readFileSync(file, 'utf8');
  const relative = path.relative(ROOT, file);
  const regex = /(['"`])([^'"`\n]{4,160})\1/g;
  let match;
  while ((match = regex.exec(source))) {
    const text = match[2];
    if (!isLikelyUiText(text)) continue;
    const line = source.slice(0, match.index).split('\n').length;
    likelyUi.push({ file: relative, line, text: text.replace(/\s+/g, ' ').trim() });
  }
}

TARGETS.forEach((target) => walk(path.join(ROOT, target)));

if (!likelyUi.length) {
  console.log('TPOMS i18n audit: no likely hardcoded UI text found.');
  process.exit(0);
}

console.log(`TPOMS i18n audit: ${likelyUi.length} likely UI strings found.`);
console.log('Review these and move real UI text to lib/i18n.ts keys.\n');
for (const item of likelyUi.slice(0, 250)) {
  console.log(`${item.file}:${item.line}  ${item.text}`);
}
if (likelyUi.length > 250) {
  console.log(`\nShowing first 250 of ${likelyUi.length}.`);
}
