#!/usr/bin/env node
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { extname, join, resolve } from 'node:path';
import { checkInvoice, parseXml, readInvoice, sbdhPayload, toXmlText, validateEn16931 } from '../dist/index.js';
import { readSignedXml, unwrapP7m } from '../dist/signatures.js';

const HELP = `eu-einvoice-reader — Local European e-invoice batch pre-check CLI
Formats: XRechnung, ZUGFeRD / Factur-X, Peppol BIS 3.0, FatturaPA, Facturae, KSeF FA(3), .p7m, .xsig

Usage:
  npx eu-einvoice-reader check <file-or-dir...> [--json] [--lang en|de|fr]

Options:
  --json          Emit machine-readable JSON report for CI/CD pipelines
  --lang <code>   Explanation language: en (default), de, fr
  -h, --help      Show this help message

Exit codes:
  0   All checked invoices passed local plausibility & covered EN 16931 rule pre-checks
  1   One or more invoices reported failed checks or parse errors
  2   Invalid CLI arguments or missing input path

Note:
  Fast local pre-check (0 bytes uploaded; not an official KoSIT XSD/Schematron certification).
  Browser batch ZIP -> DATEV / Excel export & ERP Integration Pilot: https://docfaro.com/pro/?ref=oss-cli
`;

async function loadDomParser() {
  if (typeof globalThis.DOMParser === 'function') return new globalThis.DOMParser();
  try {
    const mod = await import('@xmldom/xmldom');
    return new mod.DOMParser();
  } catch {
    process.stderr.write('Missing XML parser in Node.js: run `npm i @xmldom/xmldom` in your project.\n');
    process.exit(2);
  }
}

function collectFiles(targets) {
  const out = [];
  const exts = new Set(['.xml', '.p7m', '.xsig']);
  const walk = (p) => {
    const st = statSync(p);
    if (st.isDirectory()) {
      for (const entry of readdirSync(p).sort()) {
        if (!entry.startsWith('.')) walk(join(p, entry));
      }
    } else if (st.isFile()) {
      const lower = p.toLowerCase();
      if (exts.has(extname(lower)) || lower.endsWith('.xml.p7m')) out.push(p);
    }
  };
  for (const t of targets) walk(resolve(t));
  return out;
}

function summarizeNumber(res) {
  if (res.format === 'ubl' || res.format === 'cii') return res.invoice.number || '(no BT-1)';
  if (res.format === 'ksef') return res.invoice.number || '(no P_2)';
  if (res.format === 'fatturapa') return res.invoice.bodies?.[0]?.number || '(no number)';
  if (res.format === 'facturae') return res.invoice.invoices?.[0]?.number || '(no number)';
  return '(unknown)';
}

async function inspectOne(filePath, parser, lang) {
  const raw = new Uint8Array(readFileSync(filePath));
  const lower = filePath.toLowerCase();
  let xmlBytes = raw;
  let envelope = null;

  if (lower.endsWith('.p7m')) {
    const unwrapped = unwrapP7m(raw);
    envelope = 'p7m';
    if (unwrapped.contentKind !== 'xml') {
      return { file: filePath, ok: true, format: `p7m(${unwrapped.contentKind})`, skippedRules: true, checksFailed: [], rulesFailed: [] };
    }
    xmlBytes = unwrapped.content;
  } else if (lower.endsWith('.xsig')) {
    const signed = await readSignedXml(raw, { parser });
    envelope = 'xsig';
    if (!signed.content.xml) {
      return { file: filePath, ok: true, format: `xsig(${signed.content.kind})`, skippedRules: true, checksFailed: [], rulesFailed: [] };
    }
    xmlBytes = new TextEncoder().encode(signed.content.xml);
  }

  const parsed = readInvoice(xmlBytes, { parser });
  const checks = checkInvoice(parsed, lang);
  const checksFailed = checks.filter((c) => c.status === 'fail').map((c) => ({ rule: c.rule, message: c.message }));

  let rulesFailed = [];
  if (parsed.format === 'ubl' || parsed.format === 'cii') {
    const xmlText = toXmlText(xmlBytes);
    const doc = parseXml(xmlText, parser);
    const inner = sbdhPayload(doc);
    if (!inner) {
      const rep = validateEn16931(xmlBytes, { parser, lang: ['en', 'de', 'fr'].includes(lang) ? lang : 'en' });
      rulesFailed = rep.findings
        .filter((f) => f.status === 'fail')
        .map((f) => ({
          rule: f.rule,
          bt: f.bt || '',
          message: f.message,
          fix: f.fix || '',
          detail: f.detail || '',
          docUrl: `https://docfaro.com/rules/${encodeURIComponent(f.rule.toLowerCase())}/?ref=oss-cli`,
        }));
    }
  }

  const ok = checksFailed.length === 0 && rulesFailed.length === 0;
  return {
    file: filePath,
    ok,
    envelope,
    format: parsed.format,
    profile: parsed.profile?.standard || parsed.format,
    invoiceNumber: summarizeNumber(parsed),
    checksFailed,
    rulesFailed,
  };
}

async function main() {
  const args = process.argv.slice(2);
  if (args.length === 0 || args.includes('-h') || args.includes('--help')) {
    process.stdout.write(HELP);
    process.exit(args.length === 0 ? 2 : 0);
  }
  const cmd = args[0];
  const rest = cmd === 'check' ? args.slice(1) : args;
  let jsonMode = false;
  let lang = 'en';
  const targets = [];

  for (let i = 0; i < rest.length; i++) {
    const a = rest[i];
    if (a === '--json') jsonMode = true;
    else if (a === '--lang' && rest[i + 1]) { lang = rest[++i]; }
    else if (a.startsWith('-')) {
      process.stderr.write(`Unknown option: ${a}\n`);
      process.exit(2);
    } else targets.push(a);
  }

  if (targets.length === 0) {
    process.stderr.write('No invoice files or directories specified. Run with --help for usage.\n');
    process.exit(2);
  }

  let files;
  try {
    files = collectFiles(targets);
  } catch (err) {
    process.stderr.write(`Cannot read target path: ${err.message}\n`);
    process.exit(2);
  }
  if (files.length === 0) {
    process.stderr.write('No .xml, .p7m or .xsig files found in target paths.\n');
    process.exit(2);
  }

  const parser = await loadDomParser();
  const results = [];
  for (const f of files) {
    try {
      results.push(await inspectOne(f, parser, lang));
    } catch (err) {
      results.push({ file: f, ok: false, error: err.message || String(err), checksFailed: [], rulesFailed: [] });
    }
  }

  const failedCount = results.filter((r) => !r.ok).length;
  const summary = {
    tool: 'eu-einvoice-reader',
    mode: 'local-precheck',
    total: results.length,
    passed: results.length - failedCount,
    failed: failedCount,
    results,
  };

  if (jsonMode) {
    process.stdout.write(JSON.stringify(summary, null, 2) + '\n');
  } else {
    for (const r of results) {
      if (r.ok) {
        process.stdout.write(`PASS  ${r.file}  [${r.profile || r.format}]  #${r.invoiceNumber || '-'}\n`);
      } else if (r.error) {
        process.stdout.write(`FAIL  ${r.file}  Parse error: ${r.error}\n`);
      } else {
        process.stdout.write(`FAIL  ${r.file}  [${r.profile || r.format}]  #${r.invoiceNumber || '-'}\n`);
        for (const c of r.checksFailed) process.stdout.write(`      - [${c.rule}] ${c.message}\n`);
        for (const f of r.rulesFailed) {
          process.stdout.write(`      - [${f.rule}${f.bt ? ' / ' + f.bt : ''}] ${f.message}${f.detail ? ' (' + f.detail + ')' : ''}${f.fix ? ' -> ' + f.fix : ''}\n`);
          process.stdout.write(`        Ref: ${f.docUrl}\n`);
        }
      }
    }
    process.stdout.write(`\nPre-check summary: ${summary.passed}/${summary.total} passed, ${summary.failed} failed (0 bytes uploaded).\n`);
    if (summary.total >= 2 || summary.failed > 0) {
      process.stdout.write(`Batch ZIP -> DATEV / Excel export & ERP Integration Pilot: https://docfaro.com/pro/?ref=oss-cli\n`);
    }
  }

  process.exit(failedCount > 0 ? 1 : 0);
}

main();
