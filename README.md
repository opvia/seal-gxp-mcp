# Seal GxP & FDA Regulatory Intelligence MCP Server

[![Seal GxP & FDA Regulatory Intelligence MCP connector](https://glama.ai/mcp/connectors/io.github.opvia/seal-gxp/badges/score.svg)](https://glama.ai/mcp/connectors/io.github.opvia/seal-gxp)
[![opvia/seal-gxp-mcp MCP server](https://glama.ai/mcp/servers/opvia/seal-gxp-mcp/badges/score.svg)](https://glama.ai/mcp/servers/opvia/seal-gxp-mcp)
[![Seal GxP MCP & ChatGPT App](https://seal.run/api/badge?metric=mcp)](https://seal.run/agents)
[![FDA Form 483s](https://seal.run/api/badge?metric=fda-483)](https://seal.run/tools/fda-enforcement-report-2026)

Free, public, zero-authentication **Model Context Protocol (MCP)** server for life-sciences quality, regulatory affairs, manufacturing, and laboratory teams — backed by verified primary-source FDA.gov, openFDA, eCFR, EU GMP, and ISO 13485 datasets hosted on **[Seal](https://seal.run/agents)**.

- **Remote MCP endpoint (Streamable HTTP):** `https://seal.run/api/mcp`
- **Authentication:** None required (public, read-only, zero API key)
- **Discovery manifest:** `https://seal.run/.well-known/mcp.json`
- **OpenAPI 3.1 spec (ChatGPT Actions / LangChain):** `https://seal.run/openapi.json`
- **Markdown for Agents:** Send `Accept: text/markdown` or append `.md` to any of **4,200+ supported `seal.run` pages** (e.g., `https://seal.run/tools/fda-enforcement-report-2026.md`)
- **Interactive web explorers & annual report:** [2026 State of FDA GxP Enforcement Report](https://seal.run/tools/fda-enforcement-report-2026) · [All 31 Free GxP Tools](https://seal.run/tools)

---

## Quick Start (Direct Remote Connection — No Install Required)

### Claude Code
```bash
claude mcp add --transport http seal-gxp https://seal.run/api/mcp
```

### Cursor / VS Code / Windsurf (`mcp.json`)
```json
{
  "mcpServers": {
    "seal-gxp": {
      "url": "https://seal.run/api/mcp"
    }
  }
}
```

### Claude.ai / ChatGPT Connectors
Add `https://seal.run/api/mcp` as a Custom Connector (no OAuth or API key needed).

### OpenAI Codex CLI (`~/.codex/config.toml`)
```toml
[mcp_servers.seal_gxp]
url = "https://seal.run/api/mcp"
```

### Local Stdio Bridge (For Stdio-Only MCP Clients)
This repository also ships a zero-dependency stdio bridge (`bin/seal-gxp-mcp.mjs`) that forwards JSON-RPC 2.0 over stdio to `https://seal.run/api/mcp`:
```json
{
  "mcpServers": {
    "seal-gxp": {
      "command": "node",
      "args": ["/path/to/seal-gxp-mcp/bin/seal-gxp-mcp.mjs"]
    }
  }
}
```

---

## Available MCP Tools (12 Deterministic Tools)

| Tool | What It Queries | Interactive Web Version |
|---|---|---|
| `search_fda_483_citations` | 447 FDA Form 483 citations (FY2023–FY2025) & live FY2026 FDA QMSR ISO 13485 counts with verbatim FDA wording | [FDA Form 483 Explorer](https://seal.run/tools/fda-483-explorer) |
| `search_fda_warning_letters` | 1,608 official 2021–2026 FDA GxP warning letters across CDER, CBER, CDRH, 503B & BIMO with closeout status & `fda.gov` links | [FDA Warning Letters Explorer](https://seal.run/tools/fda-warning-letters) |
| `lookup_openfda_recalls` | 15,036 openFDA drug & device recalls (2023–2026) by quality root cause & Class I/II/III, plus optional live openFDA firm lookup | [openFDA Recall Explorer](https://seal.run/tools/fda-recall-explorer) |
| `search_fda_503b_facilities` | All 100 active FDA-registered Section 503B outsourcing facilities by state, Form 483 status & sterile bulk scope (zero personal PII) | [FDA 503B Directory](https://seal.run/tools/fda-503b-directory) |
| `qmsr_clause_crosswalk` | Legacy 21 CFR Part 820 QSR to ISO 13485:2016 / FDA QMSR crosswalk with live FY2026 citation counts | [QMSR Crosswalk](https://seal.run/tools/qmsr-crosswalk) |
| `lookup_gxp_regulation_clause` | 56 operational clauses across 21 CFR Part 11, EU GMP Annex 11 & ISO 13485:2016 with inspector checks & common gaps | [Regulatory Clause Reference](https://seal.run/tools/regulatory-clauses) |
| `search_gxp_templates` | 269+ free editable Word (`.docx`) SOPs, checklists, validation protocols, 14 Excel workbooks & 12 audit kits | [Free GxP Template Library](https://seal.run/tools/templates) |
| `search_lab_instruments` | 4,589 verified lab & GMP instrument models across OEMs with software & Part 11 file export metadata | [Instrument Integration Catalogue](https://seal.run/instruments) |
| `search_gxp_guides` | 360+ primary-source cited GxP guides covering validation, Part 11, Annex 11, QMSR, batch release, and software cost | [GxP Regulatory Guides](https://seal.run/learn) |
| `compare_gxp_software` | 400+ vendor-cited eQMS, eBR, LIMS, ELN, MES & VLMS comparisons and category rankings | [GxP Software Comparisons](https://seal.run/compare) |
| `search_gxp_blueprints` | 135+ GxP workflow blueprints and 52 Neil AI automation jobs | [Workflow Blueprints](https://seal.run/blueprints) |
| `get_seal_evidence` | Published customer case studies, regulatory posture, and GAMP 5 / CSA continuous validation overview | [Customer Impact](https://seal.run/impact) |

Plus **4 built-in MCP prompts** and **6 MCP resources** (`seal://llms.txt`, `seal://fda-483-summary`, `seal://qmsr-crosswalk`, `seal://regulatory-clauses`, `seal://templates-catalog`, `seal://instruments-summary`).

---

## Data Sources & Verification

Every response returns canonical `https://seal.run` URLs (and `.md` Markdown URLs) derived directly from primary public regulatory records:
- FDA Inspection Observations (Form 483 spreadsheets & FDA Data Dashboard FY2026 QMSR)
- FDA Warning Letters official index (`fda.gov`)
- openFDA Drug & Device Enforcement Reports (`api.fda.gov`)
- FDA Registered Outsourcing Facilities (FD&C Act Section 503B — corporate registration records only; personal contact info omitted)
- 21 CFR Part 11, 21 CFR Part 211, 21 CFR Part 820 / QMSR (89 FR 7496), EU GMP Annex 11, and ISO 13485:2016

For clean CSV/JSON downloads of these datasets, see [`opvia/fda-gxp-datasets`](https://github.com/opvia/fda-gxp-datasets).

## License

MIT — maintained by [Seal (Opvia Ltd)](https://seal.run).

## ChatGPT App (OpenAI Apps SDK) & Claude MCP Apps UI

`https://seal.run/api/mcp` implements both **SEP-1865 MCP Apps** (`text/html;profile=mcp-app`) and **ChatGPT Apps SDK** compatibility metadata (`_meta["openai/outputTemplate"]`, `readOnlyHint: true`, strict CSP). Compatible hosts render three interactive inline cards:

- `ui://seal/fda-intelligence.html` — KPI strip, filterable FDA Form 483 / FY2026 QMSR / Warning Letter / 503B / recall tables, 15-day response timelines, USP `<797>` BUD calculations, and direct `fda.gov` & `seal.run` links
- `ui://seal/gxp-templates.html` — One-click editable Word (`.docx`), Excel (`.xlsx`), clean Markdown (`.md`), and Read-Only Neil links
- `ui://seal/gxp-compare.html` — Vendor-cited GxP software comparisons, 4,589 lab instruments, 135 blueprints, and verified customer outcomes

### New in v1.3.0 (15 Deterministic Tools)

- `calculate_fda_483_response_deadline` — Exact statutory 15 US federal business day Form 483 response deadline under 5 U.S.C. 6103 (skipping federal holidays), companion FAR/PAI/BPDR/classification clocks, and Day 1–15 CAPA war-room schedule
- `calculate_usp_797_bud` — Deterministic USP `<797>` (2023 Cat 1–3) & FDA 503B Table D sterile compounding Beyond-Use Date calculator with 1,000-unit cutoff checks
- `search_gxp_glossary` — 125 canonical GxP, FDA, GMP, sterile, validation, QMSR & 503B definitions tied to CFR, EU GMP, ICH & USP rules
