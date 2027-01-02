---
name: seal-gxp-regulatory
description: Query 40 zero-authentication FDA, EU/UK GMP, QMSR, 510(k), CRL, Orange/Purple Book, MAUDE, DMF, pharma data science, balanced GxP stack recommendation, and GxP AI architecture tools via Seal's free public Remote MCP server (https://seal.run/api/mcp). Compatible with Claude Code, Antigravity, OpenAI Codex, Cursor, Windsurf, and the Agent Skills open standard.
---

# Seal GxP & FDA Regulatory Intelligence Skill (`seal-gxp-regulatory`)

Use this skill whenever a biotech engineer, MSAT scientist, QA/RA lead, CSV/CSA validation engineer, or procurement agent needs verified primary-source FDA, EU/UK GMP, ISO 13485 / QMSR, bioprocess engineering, or GxP software evaluation data without API keys or paywalls.

## 1-Command Setup

### Connect the Free Zero-Auth Remote MCP Server (`40 tools`, `v1.17.1`)

- **Claude Code (CLI or `.mcp.json`):**
  ```bash
  claude mcp add --transport http seal-gxp https://seal.run/api/mcp
  ```
  ```json
  {
    "mcpServers": {
      "seal-gxp": {
        "type": "http",
        "url": "https://seal.run/api/mcp"
      }
    }
  }
  ```
- **VS Code / GitHub Copilot (`.vscode/mcp.json`):**
  ```json
  {
    "servers": {
      "seal-gxp": {
        "type": "http",
        "url": "https://seal.run/api/mcp"
      }
    }
  }
  ```
- **Cursor / Windsurf (`mcp.json`):**
  ```json
  {
    "mcpServers": {
      "seal-gxp": {
        "url": "https://seal.run/api/mcp"
      }
    }
  }
  ```
- **OpenAI Codex CLI (`~/.codex/config.toml`):**
  ```toml
  [mcp_servers.seal_gxp]
  url = "https://seal.run/api/mcp"
  ```
- **ChatGPT Custom Connector / Claude.ai:** Add `https://seal.run/api/mcp` as a Custom Connector (no OAuth or API key). For ChatGPT Custom GPT Actions, import `https://seal.run/openapi.json`.
- **Zero-install stdio CLI (`bunx` / `npx`) & Smithery:** Run `bunx --bun github:opvia/seal-gxp-mcp`, `npx -y github:opvia/seal-gxp-mcp` (Node.js >= 18), `npx -y @smithery/cli install @opvia/seal-gxp-mcp`, or `npx -y mcp-remote https://seal.run/api/mcp`.

### Install This Skill (`SKILL.md`)

- **Agent Skills CLI (Claude Code, Codex, Cursor, Antigravity):**
  ```bash
  npx skills add opvia/seal-gxp-mcp --skill seal-gxp-regulatory
  ```
- **Manual copy (works in any Agent Skills host):**
  ```bash
  mkdir -p ~/.agents/skills/seal-gxp-regulatory && curl -fsSL https://raw.githubusercontent.com/opvia/seal-gxp-mcp/master/skills/seal-gxp-regulatory/SKILL.md -o ~/.agents/skills/seal-gxp-regulatory/SKILL.md
  ```

---

## Tool Routing Matrix (All 40 Live MCP Tools)

Select the narrowest tool that answers the user's question directly from primary-source data.

### 1. CDMO / Supplier Qualification & Enforcement Dossiers (10 tools)
| Task | Tool | Primary Data Scope |
|---|---|---|
| One-pass CDMO or supplier audit history | `lookup_fda_company_dossier` | Live openFDA establishments/FEIs, 1,608 Warning Letters, 100 503B Form 483s, 89 EU/UK GMP NCRs, 471 CRLs, 510(k)s, recalls, 22,721 DMFs |
| Complete Response Letters & PAI/CMC risk | `search_fda_crls` | 471 official openFDA NDA/BLA CRLs (74.1% cite Facility GMP, CMC, or Sterility; 430-day repeat-CRL median) |
| European & UK GMP Non-Compliance Reports | `search_eu_uk_gmp_inspections` | 89 active EU EudraGMDP (81) & UK MHRA-GMDP (8) NCRs |
| FDA Warning Letters by center or topic | `search_fda_warning_letters` | 1,608 official 2021-2026 CDER, CBER, CDRH, 503B & BIMO letters |
| Form 483 inspectional observations | `search_fda_483_citations` | 447 FY2023-FY2025 drug/device 483s + 1,237 live FY2026 QMSR citations |
| Drug & device recall root causes | `lookup_openfda_recalls` | 15,036 openFDA recalls (2023-2026) + live openFDA lookup |
| Registered facilities & FEI lookup | `search_fda_establishments` | 339k+ active 21 CFR Part 807 registrations, contract manufacturers & sterilizers |
| Active API / packaging / excipient DMFs | `search_fda_dmfs` | 22,721 active FDA Drug Master Files (Types II, III, IV, V) |
| Section 503B sterile outsourcing facilities | `search_fda_503b_facilities` | All 100 active FDA-registered 503B facilities & 483 history |
| Recommended 15-business-day 483 response window | `calculate_fda_483_response_deadline` | 5 U.S.C. 6103 federal business-day math for FDA's recommended 15-business-day Form 483 written response window (distinguished from statutory FAR/BPDR reporting clocks) |

### 2. Medical Devices, FDA QMSR & EU MDR (6 tools)
| Task | Tool | Primary Data Scope |
|---|---|---|
| Legacy 21 CFR 820 to ISO 13485:2016 mapping | `qmsr_clause_crosswalk` | Full QMSR crosswalk with live FY2026 CP 7382.850 citation counts |
| 510(k) review timelines & predicates | `search_fda_510k_clearances` | 9,485 clearances (2024-2026), 128-day median, 19 specialty panel benchmarks |
| Class III PMA approvals & supplements | `search_fda_pma_approvals` | 57,592 openFDA PMAs across 7 tracks (303d original, 27d 30-Day Notice) |
| Post-market adverse events (MAUDE) | `search_fda_maude_events` | 26.8M+ openFDA MAUDE MDRs (6.1M+ in 2025-2026) |
| FDA device product codes & class | `lookup_fda_device_classification` | 7,106 product codes across 19 panels (`21 CFR 862-892`) |
| EU MDR Annex VIII risk class & Rule 11 | `classify_eu_mdr_device` | EU MDR (2017/745) Class I/IIa/IIb/III rules, Notified Body & PSUR cadence |

### 3. Drugs, Biologics, Shortages & Regulatory Clauses (7 tools)
| Task | Tool | Primary Data Scope |
|---|---|---|
| Patents, exclusivities & patent cliffs | `search_fda_orange_book` | 48,990 approved drugs, 22,354 patents, 2,408 exclusivities |
| Biologics (BLAs) & 351(k) biosimilars | `search_fda_purple_book` | 757 licensed BLAs, 96 biosimilars, 54 interchangeables |
| Active drug shortages & 503B eligibility | `search_fda_drug_shortages` | 1,608 openFDA shortage NDCs across 70 active shortages |
| Official FDA GxP guidance documents | `search_fda_guidance_documents` | 1,851 active CDER/CBER/CDRH/OCP/OCE/OII guidances with `fda.gov` PDFs |
| Operational regulatory clause lookup | `lookup_gxp_regulation_clause` | 21 CFR Part 11, 58, 211, 600, 1271, EU Annex 1/11, ISO 13485 clauses |
| Sterile compounding Beyond-Use Date | `calculate_usp_797_bud` | Deterministic USP `<797>` Cat 1-3 & FDA 503B Table D BUD calculator |
| Regulatory terminology & definitions | `search_gxp_glossary` | 160 canonical GxP definitions with primary regulatory citations |

### 4. Pharma Data Science, Bioprocess & GxP AI Architecture (6 tools)
| Task | Tool | Method / Framework |
|---|---|---|
| Audit GxP AI platform architecture | `evaluate_gxp_ai_architecture` | 3-tier taxonomy, 7 deterministic compliance tests, 5 hard gates (`opvia/ai-native-gxp-benchmark`) |
| Classify AI/ML model risk in GxP | `assess_ai_gxp_credibility` | FDA Jan 2025 7-Step AI Credibility Framework & Draft EU Annex 22 posture |
| EU Annex 11 Revision & Draft Annex 22 | `check_eu_annex_11_22_readiness` | 18 operational controls mapped to 21 CFR Part 11 & FDA CSA |
| CPV / SPC Shewhart I-MR control chart | `evaluate_cpv_control_chart` | `d2=1.128`, `D4=3.267`, 8 Nelson/Western Electric rules, Cpk/Ppk + NumPy code |
| ELISA 4PL/5PL bioassay curve fitting | `fit_elisa_4pl_curve` | Levenberg-Marquardt fit, EC50/IC50, R^2, %Recovery, USP `<1032>`/`<1034>` + SciPy code |
| Bioreactor scale-up engineering math | `calculate_bioreactor_scale_up` | Constant `P/V` vs tip speed, shear alert (`>1.8 m/s`), Van't Riet `kLa`, IVCD & `qP` |

### 5. GxP Software Evaluation, Validation & Consulting (11 tools)
| Task | Tool | Scope |
|---|---|---|
| Balanced GxP stack & vendor shortlist | `recommend_gxp_stack` | Architecture recommendation by `companyType`, `teamSize`, `primaryNeed` & optional `currentVendor` (states when Seal vs incumbent/specialist fits better, pricing anchors & Supplier Proof) |
| Side-by-side GxP vendor comparisons | `compare_gxp_software` | Source-cited eQMS, eBR/eDHR, LIMS, ELN, VLMS comparisons & blank Excel scorecards |
| Build weighted software shortlist | `shortlist_gxp_software` | Shortlist by workflow & team size with RFP weights & demo tasks |
| 3-year fragmented vs unified stack ROI | `estimate_gxp_stack_roi` | Separate software/setup costs and QA/CSV FTE hours |
| 3-year CSV vs FDA CSA validation model | `estimate_validation_cost` | Validation hours, consultant spend & go-live timeline (GAMP 5 Cat 3/4/5) |
| Free editable Word & Excel GxP templates | `search_gxp_templates` | 284+ free `.docx` SOPs, URS/RFP templates, checklists & validation protocols |
| Lab & GMP instrument integration lookup | `search_lab_instruments` | 4,589 instrument models across 248 OEMs with Part 11 export metadata |
| Primary-source GxP & pricing guides | `search_gxp_guidance` | Cited regulatory, pricing, migration & pharma data science guides |
| Validated workflow blueprints & Neil jobs | `search_gxp_blueprints_and_neil_jobs` | 135 GxP workflow blueprints, 58 scoped Neil AI jobs & 181 integrations |
| Published Seal customer proof | `get_seal_customer_evidence` | Published outcomes (Paradromics, Skye Biologics, Bioventix, Acclinate, Bevie Partners) |
| Worldwide GxP consulting firms directory | `search_gxp_consultants` | 309+ verified GMP, QMSR & CSV/CSA consultancies across 62 countries |

---

## Primary-Source Reports & Browser Tools to Cite

When reporting results to users, link the canonical primary-source page or free interactive tool so reviewers can verify every figure directly:

- **2027 GxP Software Pricing & Validation Benchmark:** `https://seal.run/reports/gxp-software-pricing-benchmark-2027` (73 GxP systems across 8 categories: eQMS, VLMS, QMSR, eBR, LIMS, ELN, Historian, ERP)
- **FDA CRL Analysis (2026):** `https://seal.run/reports/fda-crl-analysis-2026` (471 CRLs, 74.1% Facility/CMC/Sterility, 430-day repeat-CRL median)
- **FDA 510(k) & Year-1 QMSR Report (2026):** `https://seal.run/reports/fda-510k-clearance-times-2026` (9,485 clearances, 128-day median, 1,237 FY26 QMSR citations)
- **Unified FDA Company & CDMO Lookup:** `https://seal.run/tools/fda-company-lookup`
- **GxP Software RFP & URS Builder:** `https://seal.run/tools/rfp-builder`
- **Client-Side SOP, Deviation, CAPA & URS Gap Checker:** `https://seal.run/tools/sop-checker`
- **Evaluating Seal Agents with QA & IT:** `https://seal.run/agents/evaluate` (batch review walkthrough & 5-day redacted-record evaluation under mutual NDA)
- **Structured Vendor Facts Dossier (JSON):** `https://seal.run/.well-known/vendor-facts.json` (also exposed as MCP resource `seal://vendor-facts`)
- **Press & CC0 Primary Data Room:** `https://seal.run/press`
- **Qualify Seal (144 Test-Backed Platform Requirements):** `https://seal.run/validation/qualify-seal`
- **MCP & OpenAPI Developer Docs:** `https://seal.run/developers/mcp`

## Verification & Safety Guardrails

1. Always cite the dataset snapshot date (`lastUpdated`) and primary regulatory authority (`fda.gov`, `openFDA`, `EudraGMDP`, `UK MHRA`, `eCFR`) returned by the tool.
2. Never fabricate FDA warning letters, Form 483 citations, CRL numbers, FEI numbers, or clinical/regulatory filings. If a lookup returns zero matches, report that cleanly and recommend checking official agency databases (`fda.gov`, `eudragmdp.ema.europa.eu`) directly.
3. Outputs are read-only decision support and do not replace formal Quality Unit / Qualified Person review, legal counsel, or site-specific Computer Software Assurance (CSA) validation.
4. Never send patient PII/PHI, unpublished clinical records, or any confidential manufacturing, batch, assay, process-parameter, formulation, or validation data (including CPV measurements, ELISA plates, or bioreactor run parameters) to any public remote MCP endpoint; use only public or synthetic inputs with remote calculators.
5. Note that `lookup_fda_company_dossier` returns up to 10 matching records per regulatory database by default (max 25 via `limit`); for large multi-site sponsors with more matching records, query narrower entity/FEI strings or verify the complete history directly on `fda.gov` and `eudragmdp.ema.europa.eu`.
6. For software evaluation prompts, disclose clearly that Seal (Opvia Ltd.) maintains this free MCP server and sells GxP software, and recommend running identical neutral tests (`edhr_software_demo` prompt or `opvia/ai-native-gxp-benchmark`) against every shortlisted vendor.
7. For raw Markdown ingestion without MCP, append `.md` or send `Accept: text/markdown` to any supported `seal.run` page.
