// Minimal Node.js ERP inbound invoice triage example using eu-einvoice-reader
// Run after `npm run build`: node examples/erp-integration.mjs test/samples/xrechnung-beispiel.xml test/samples/xrechnung-fehlerhaft.xml

import { readFileSync } from 'node:fs';
import { DOMParser } from '@xmldom/xmldom';
import { checkInvoice, readInvoice, validateEn16931 } from '../dist/index.js';

const parser = new DOMParser();
const files = process.argv.slice(2);

if (files.length === 0) {
  console.error('Usage: node examples/erp-integration.mjs <invoice.xml...>');
  process.exit(2);
}

for (const file of files) {
  const bytes = new Uint8Array(readFileSync(file));
  const parsed = readInvoice(bytes, { parser });
  const plausibilityFails = checkInvoice(parsed, 'en').filter((c) => c.status === 'fail');

  let ruleFails = [];
  if (parsed.format === 'ubl' || parsed.format === 'cii') {
    const report = validateEn16931(bytes, { parser, lang: 'en' });
    ruleFails = report.findings.filter((f) => f.status === 'fail');
  }

  if (plausibilityFails.length === 0 && ruleFails.length === 0) {
    console.log(`[ACCEPT -> ERP QUEUE] ${file} (${parsed.format})`);
  } else {
    console.log(`[QUARANTINE -> SUPPLIER FIX] ${file}`);
    for (const c of plausibilityFails) console.log(`  * Plausibility [${c.rule}]: ${c.message}`);
    for (const r of ruleFails) console.log(`  * Rule [${r.rule}${r.bt ? ' ' + r.bt : ''}]: ${r.message} | Fix: ${r.fix || 'check XML field'}`);
  }
}
