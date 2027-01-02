# Logos of shares

Marks of the companies whose shares a PEA or a compte-titres can hold (#1955), shown only to name the company; they remain their owners' trademarks. Capi serves them itself, so nobody learns what a user holds.

The `.svg` tiles are drawn by `node scripts/title-logos.mjs --write` from [Simple Icons](https://simpleicons.org) (CC0-1.0), which `pnpm lint` checks: never edit them by hand. Which share has which mark is kept by hand in `scripts/title-marks.mjs`, by ISIN.

The `.png` pictures below are kept by hand, 160 × 160 px on white, cropped to the mark when the whole logo would not read at 44 px. Taken on 2027-01-01 from Wikimedia Commons, where each file is marked public domain (too simple for copyright).

| File                | Source on Commons                                       |
| ------------------- | ------------------------------------------------------- |
| `air-liquide.png`   | `File:Air Liquide - logo (France, 2017).svg` (its mark) |
| `alstom.png`        | `File:Alstom logo.svg`                                  |
| `amazon.png`        | `File:Amazon icon.svg`                                  |
| `arcelormittal.png` | `File:ArcelorMittal.svg` (its mark)                     |
| `asml.png`          | `File:ASML Holding N.V. logo.svg`                       |
| `axa.png`           | `File:AXA Logo.svg`                                     |
| `capgemini.png`     | `File:Capgemini 201x logo.svg` (its mark)               |
| `engie.png`         | `File:Logo-engie.svg`                                   |
| `loreal.png`        | `File:L'Oréal logo.svg`                                 |
| `lvmh.png`          | `File:LVMH logo.svg` (its first line)                   |
| `microsoft.png`     | `File:Microsoft logo.svg`                               |
| `safran.png`        | `File:Logo Safran.svg` (its mark)                       |
| `sanofi.png`        | `File:Sanofi logo.svg`                                  |
| `stellantis.png`    | `File:Stellantis.svg`                                   |
| `thales.png`        | `File:Thales Logo.svg`                                  |
| `veolia.png`        | `File:Veolia logo.svg` (its mark)                       |
| `vinci.png`         | `File:Vinci (Unternehmen) logo.svg` (its mark)          |

BNP Paribas, Crédit Agricole and Société Générale have their picture in `public/banks/`. A share without a file whose licence allows it keeps its first letter: Danone's asks for a credit wherever it shows (CC BY-SA), none was found there for TotalEnergies, Hermès and Kering.

To add one, put its file here and in the phone app's `apps/mobile/assets/titles/`, its line above, and its ISIN in `packages/shared/src/title-logos.ts`.
