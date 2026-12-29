# GitHub Actions CI: Local E-Invoice Batch Pre-Check

Run `eu-einvoice-reader` in CI to catch broken XRechnung, ZUGFeRD / Factur-X, Peppol BIS 3.0, FatturaPA, Facturae, and KSeF FA(3) fixtures or generated ERP exports before deployment.

All checks execute locally inside your runner with zero external uploads. This runs fast arithmetic and covered business-rule pre-checks; pair it with official national XSD/Schematron validators (such as KoSIT) when legal certification is required.

## Example workflow (`.github/workflows/einvoice-precheck.yml`)

```yaml
name: E-Invoice Pre-Check

on:
  pull_request:
    paths:
      - 'invoices/**'
      - 'fixtures/**'
  push:
    branches: [main]

jobs:
  precheck:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: '22'
      - run: npm install --no-save eu-einvoice-reader @xmldom/xmldom
      - name: Run EN 16931 & national format pre-check
        run: npx eu-einvoice-reader check ./invoices --lang en
```

## Accounting & ERP Batch Workflows

- **Zero-upload browser batch export (up to 500 files -> Excel, CSV, DATEV format):** https://docfaro.com/pro/?ref=oss-ci
- **Custom ERP / On-Premise Docker & White-Label SDK Integration Pilot:** https://docfaro.com/pro/?ref=oss-pilot
