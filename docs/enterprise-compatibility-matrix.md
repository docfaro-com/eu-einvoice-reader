# Enterprise Compatibility & Format Matrix (2027 EU Mandate Edition)

`eu-einvoice-reader` provides deterministic, zero-upload local parsing and rule pre-checking across the major European B2B/B2G e-invoicing standards entering mandatory enforcement between 2026 and 2028.

| Jurisdiction & Mandate Window | Standard / Syntax | Profile / Version Support | Plausibility & Rule Pre-Checks | Signed Envelope Unwrapping |
|---|---|---|---|---|
| **Germany** (B2B reception active; >EUR 800k issuance transition ends Jan 1, 2027) | XRechnung (UBL 2.1 & CII D16B), ZUGFeRD | XRechnung 2.x / 3.0.x, ZUGFeRD 1.0 / 2.x (MINIMUM to EXTENDED / XRECHNUNG) | Totals arithmetic, VAT breakdown, IBAN check digits, covered EN 16931 & `BR-DE-*` rules (including `BT-10` Leitweg-ID) | `.p7m` / `.xsig` |
| **Belgium & EU Cross-Border** (Belgian B2B active since Jan 1, 2026) | Peppol BIS Billing 3.0 (UBL 2.1 + SBDH) | Invoice & CreditNote (standalone or inside StandardBusinessDocumentHeader) | Totals, VAT per rate, Belgian KBO/BCE enterprise check digits, covered EN 16931 rules | `.p7m` / `.xsig` |
| **France** (Universal reception Sep 2026; SME issuance Sep 2027) | Factur-X / UBL 2.1 / CII D16B | Factur-X 1.0.x (MINIMUM, BASIC WL, BASIC, EN 16931, EXTENDED) | Covered EN 16931 rules with native French (`--lang fr`) explanations & fix hints | `.p7m` / `.xsig` |
| **Poland** (KSeF phased 2026-2027) | KSeF XML | FA(2) and FA(3) (`crd.gov.pl` namespaces) | VAT rate rows (`P_13_*` / `P_14_*`), NIP & Polish bank account check digits, KOD I verification URL builder | `.p7m` / `.xsig` |
| **Italy** (SDI active) | FatturaPA | FPA12 & FPR12 v1.2.x (multi-body invoice lots, ISO-8859-1 & UTF-8) | Multi-body invoice extraction, supplier/buyer tax IDs, line & summary extraction | CAdES `.p7m` (DER & Base64, nested envelopes) |
| **Spain** (FACe active; VeriFactu software deadlines Jan/Jul 2027) | Facturae | Facturae 3.1, 3.2, 3.2.1, 3.2.2 (single & batch) | Totals arithmetic, NIF/CIF & IBAN check characters, DIR3 administrative centres | XAdES `.xsig` (enveloped, enveloping, detached) |

## Pre-Check Scope vs. Official Legal Validators

- **Local Pre-Check (`eu-einvoice-reader` & `docfaro.com`):** Runs in <5 ms per XML directly inside V8 (browser or Node.js) with **0 bytes uploaded** (strict DSGVO / GDPR data residency). Ideal for instant user feedback on upload dropzones, ERP inbound triage, and fast CI smoke gates.
- **Official Certification:** Does not execute full XSD or Java XSLT Schematron engines (such as the official German KoSIT Validator). Pair this library's fast pre-check with official national validators where statutory certification archiving is required.

## Commercial Batch & ERP Integration Options

- **Docfaro Pro (Self-Serve Browser Batch Workbench):** Drop up to 500 XRechnung / ZUGFeRD / EU e-invoices as a ZIP locally in your browser and export merged Excel, CSV, or DATEV-formatted booking tables -> https://docfaro.com/pro/?ref=oss-matrix
- **Docfaro Integration Pilot & On-Premise SDK:** Custom ERP / DMS inbound mapping, Docker batch appliances, and white-label embedded viewer/pre-check licensing for European accounting software vendors -> https://docfaro.com/pro/?ref=oss-pilot
