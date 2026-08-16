const fs = require("fs");

const file = "app/api/tpoms-translate/route.ts";
let code = fs.readFileSync(file, "utf8");

const oldBlock = `  texts = Array.isArray(body?.texts)
  ? Array.from(new Set(body.texts.map(cleanText).filter(Boolean))).slice(0, 200)
  : [];`;

const newBlock = `  const rawTexts = Array.isArray(body?.texts) ? body.texts : [];

  texts = Array.from(
    new Set(
      rawTexts
        .filter((item): item is string => typeof item === 'string')
        .map(cleanText)
        .filter(Boolean)
    )
  ).slice(0, 200);`;

if (!code.includes(oldBlock)) {
  console.error("Target block not found. Please open app/api/tpoms-translate/route.ts and check lines around body?.texts.");
  process.exit(1);
}

code = code.replace(oldBlock, newBlock);

fs.writeFileSync(file, code, "utf8");
console.log("Fixed tpoms-translate texts type issue.");
