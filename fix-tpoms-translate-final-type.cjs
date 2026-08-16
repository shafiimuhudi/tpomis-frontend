const fs = require("fs");

const file = "app/api/tpoms-translate/route.ts";
let code = fs.readFileSync(file, "utf8");

const pattern = /const rawTexts = Array\.isArray\(body\?\.texts\) \? body\.texts : \[\];\s*texts = Array\.from\(\s*new Set\(\s*rawTexts\s*\.filter\(\(item\): item is string => typeof item === 'string'\)\s*\.map\(cleanText\)\s*\.filter\(Boolean\)\s*\)\s*\)\.slice\(0, 200\);/m;

const replacement = `const rawTexts: string[] = Array.isArray(body?.texts)
    ? body.texts.filter((item: unknown): item is string => typeof item === 'string')
    : [];

  const cleanedTexts: string[] = rawTexts
    .map((item: string) => cleanText(item))
    .filter((item: string) => item.length > 0);

  texts = Array.from(new Set<string>(cleanedTexts)).slice(0, 200);`;

if (!pattern.test(code)) {
  console.error("Target block not found. Showing nearby lines:");
  const lines = code.split(/\\r?\\n/);
  lines.slice(55, 75).forEach((line, i) => console.log(String(i + 56).padStart(4), line));
  process.exit(1);
}

code = code.replace(pattern, replacement);

fs.writeFileSync(file, code, "utf8");
console.log("Final TypeScript fix applied to tpoms-translate route.");
