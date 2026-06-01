#!/usr/bin/env node
/**
 * ECC Quality Gate (from affaan-m/ecc)
 * PostToolUse hook: checks .ts/.tsx edits for console.log and other patterns.
 * Runs fast — no compilation, just pattern matching.
 */
'use strict';

const fs = require('fs');
const path = require('path');

async function readStdin() {
  if (process.stdin.isTTY) return '';
  return new Promise((resolve) => {
    let data = '';
    const timer = setTimeout(() => {
      process.stdin.removeAllListeners();
      process.stdin.pause();
      resolve(data);
    }, 400);
    process.stdin.setEncoding('utf8');
    process.stdin.on('data', (c) => { data += c; });
    process.stdin.on('end', () => { clearTimeout(timer); resolve(data); });
    process.stdin.on('error', () => { clearTimeout(timer); resolve(data); });
    process.stdin.resume();
  });
}

async function main() {
  const raw = await readStdin();
  let hookInput = {};
  try { if (raw.trim()) hookInput = JSON.parse(raw); } catch (_) {}

  const toolInput = hookInput.toolInput || hookInput.tool_input || {};
  const filePath = toolInput.file_path || '';

  // Only check TypeScript / TSX files
  const ext = path.extname(filePath).toLowerCase();
  if (!['.ts', '.tsx', '.js', '.jsx'].includes(ext)) {
    process.exit(0);
  }

  let source = '';
  try { source = fs.readFileSync(filePath, 'utf8'); } catch (_) {
    process.exit(0);
  }

  const warnings = [];

  // Console.log detection (ECC rule: no console.log in production code)
  const consoleLogs = source.match(/console\.log\s*\(/g);
  if (consoleLogs) {
    warnings.push(`[ECC] console.log found (${consoleLogs.length}x) in ${path.basename(filePath)} — use a logger or remove before commit`);
  }

  // any cast detection (ECC rule: no `any`, use `unknown`)
  const anyCount = (source.match(/:\s*any\b/g) || []).length;
  if (anyCount > 2) {
    warnings.push(`[ECC] ${anyCount} uses of \`any\` type in ${path.basename(filePath)} — prefer \`unknown\` with narrowing`);
  }

  // Hardcoded secrets heuristic (ECC security rule)
  const secretPatterns = [
    /(['"`])sk-[A-Za-z0-9]{20,}\1/,
    /(['"`])eyJ[A-Za-z0-9+/]{20,}\1/,
    /process\.env\.\w+\s*=\s*['"`][^'"` ]{10,}['"`]/,
  ];
  for (const pat of secretPatterns) {
    if (pat.test(source)) {
      warnings.push(`[ECC] Possible hardcoded secret detected in ${path.basename(filePath)} — move to env vars`);
      break;
    }
  }

  if (warnings.length > 0) {
    console.log('\n' + warnings.join('\n') + '\n');
  }

  process.exit(0);
}

main().catch(() => process.exit(0));
