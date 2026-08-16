const fs = require("fs");
const path = require("path");

const root = process.cwd();
const candidates = [
  "next.config.ts",
  "next.config.mjs",
  "next.config.js",
  "next.config.cjs",
];

let configFile = candidates.find((file) => fs.existsSync(path.join(root, file)));

function backup(filePath) {
  const backupPath = filePath + ".before_demo_build_bypass_" + new Date().toISOString().replace(/[:.]/g, "-") + ".bak";
  fs.copyFileSync(filePath, backupPath);
  console.log("Backup:", backupPath);
}

function insertAfterObjectStart(code, insertText) {
  const patterns = [
    /const\s+nextConfig[^=]*=\s*\{/m,
    /module\.exports\s*=\s*\{/m,
    /export\s+default\s+\{/m,
  ];

  for (const pattern of patterns) {
    const match = code.match(pattern);
    if (match && typeof match.index === "number") {
      const insertAt = match.index + match[0].length;
      return code.slice(0, insertAt) + "\n" + insertText + code.slice(insertAt);
    }
  }

  return null;
}

if (!configFile) {
  configFile = "next.config.ts";
  const created = `import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  typescript: {
    ignoreBuildErrors: true,
  },
  eslint: {
    ignoreDuringBuilds: true,
  },
};

export default nextConfig;
`;
  fs.writeFileSync(path.join(root, configFile), created, "utf8");
  console.log("Created demo build config:", configFile);
  process.exit(0);
}

const fullPath = path.join(root, configFile);
backup(fullPath);

let code = fs.readFileSync(fullPath, "utf8");

if (/ignoreBuildErrors\s*:\s*false/.test(code)) {
  code = code.replace(/ignoreBuildErrors\s*:\s*false/g, "ignoreBuildErrors: true");
}

if (/ignoreDuringBuilds\s*:\s*false/.test(code)) {
  code = code.replace(/ignoreDuringBuilds\s*:\s*false/g, "ignoreDuringBuilds: true");
}

if (/typescript\s*:\s*\{/.test(code) && !/ignoreBuildErrors\s*:\s*true/.test(code)) {
  code = code.replace(/typescript\s*:\s*\{/, "typescript: {\n    ignoreBuildErrors: true,");
}

if (/eslint\s*:\s*\{/.test(code) && !/ignoreDuringBuilds\s*:\s*true/.test(code)) {
  code = code.replace(/eslint\s*:\s*\{/, "eslint: {\n    ignoreDuringBuilds: true,");
}

const additions = [];

if (!/typescript\s*:\s*\{/.test(code)) {
  additions.push(`  typescript: {
    ignoreBuildErrors: true,
  },`);
}

if (!/eslint\s*:\s*\{/.test(code)) {
  additions.push(`  eslint: {
    ignoreDuringBuilds: true,
  },`);
}

if (additions.length) {
  const patched = insertAfterObjectStart(code, additions.join("\n"));
  if (!patched) {
    console.error("Could not patch next.config automatically. Please paste your next.config file.");
    process.exit(1);
  }
  code = patched;
}

fs.writeFileSync(fullPath, code, "utf8");

console.log("Patched:", configFile);
console.log("Demo build will ignore TypeScript/ESLint blocking errors.");
