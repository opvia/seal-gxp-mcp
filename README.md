# Seal GxP AI, FDA & Pharma Data Science MCP Server

[![Seal GxP & FDA Regulatory Intelligence MCP connector](https://glama.ai/mcp/connectors/io.github.opvia/seal-gxp/badges/score.svg)](https://glama.ai/mcp/connectors/io.github.opvia/seal-gxp)
[![opvia/seal-gxp-mcp MCP server](https://glama.ai/mcp/servers/opvia/seal-gxp-mcp/badges/score.svg)](https://glama.ai/mcp/servers/opvia/seal-gxp-mcp)
[![Seal GxP MCP & ChatGPT App](https://seal.run/api/badge?metric=mcp)](https://seal.run/agents)

Free, public, read-only **Model Context Protocol (MCP)** server for pharmaceutical, biotech, CDMO, 503B compounding and medical device teams. It searches public FDA data, EU and UK GMP inspection reports and summaries of GxP regulations, runs bioprocess, compounding and validation calculators, and offers Seal's own templates, guides and software comparisons. Each result names its source. It is hosted by **[Seal](https://seal.run)**, an **AI-native GxP platform** ([MCP & AI Agents](https://seal.run/agents)). This repository holds its registry listing and a small bridge for clients that only run local servers.

- **Remote MCP endpoint (Streamable HTTP):** `https://seal.run/api/mcp` (alias: `https://seal.run/mcp`)
- **Authentication:** None required (public, read-only, zero API key)
- **MCP server card:** `https://seal.run/.well-known/mcp/server-card.json`
- **Discovery manifest:** `https://seal.run/.well-known/mcp.json`
- **OpenAPI 3.1 spec:** `https://seal.run/openapi.json`
- **Markdown for Agents:** Send `Accept: text/markdown` or append `.md` to a supported `seal.run` page (e.g., `https://seal.run/gxp-ai.md`, `https://seal.run/tools/cpv-control-chart-calculator.md`)
- **GxP AI platform hub:** [seal.run/gxp-ai](https://seal.run/gxp-ai)
- **Free interactive GxP tools:** [seal.run/tools](https://seal.run/tools)

---

## Compare software using a worked example

[Try the nine-device eDHR exercise](https://seal.run/tools/edhr-traceability-test?utm_source=github&utm_medium=referral&utm_campaign=edhr_mcp#reviewer) with ChatGPT, Claude or another text assistant. The [plain text prompt](https://seal.run/tools/edhr-traceability-test/reviewer.txt) contains the fictional records. Use the same test for each supplier, including Seal, which publishes this project and sells eDHR software.

With an MCP client, request `edhr_software_demo` through `prompts/get`. It takes no arguments. Keep the answer key private and give suppliers the [five CSVs and brief](https://seal.run/tools/edhr-traceability-test/vendor.zip). For a local check, the [open-source demo skill](https://github.com/opvia/gxp-agent-skills/tree/main/skills/edhr-software-demo) compares a fictional export against the expected rows, including duplicates and other clients' records.

### Find a comparison or published customer example

| Request | Example input | What to check |
| --- | --- | --- |
| `evaluate_gxp_ai_architecture` | `{}` or `{"tier":"tier-3","framework":"21 CFR Part 11"}` | Read the three architecture tiers and seven tests in Seal's own [`opvia/ai-native-gxp-benchmark`](https://github.com/opvia/ai-native-gxp-benchmark), or only those that match the filters. Each test lists the rules it relates to. A score is not evidence of compliance. |
| `compare_gxp_software` | `{"q":"MasterControl vs. Qualio","limit":1}` | Follow the [head-to-head comparison](https://seal.run/compare/vs/mastercontrol-vs-qualio) and open the blank Excel scorecard in `buyerGuides[0].scorecardUrl`. |
| `compare_gxp_software` | `{"q":"AI-native GxP platform","limit":1}` | Compare suppliers in the [AI-Native GxP Platform guide](https://seal.run/compare/best/ai-native-gxp-platform). Seal wrote it and is one of them. |
| `compare_gxp_software` | `{"q":"QMS LIMS batch records","limit":1}` | Review the questions in the [combined software guide](https://seal.run/compare/best/unified-eqms-ebr-lims-platform). |
| `get_seal_customer_evidence` | `{"q":"medical device eQMS"}` | Check the systems and workflow described by [Paradromics](https://seal.run/impact/paradromics). A case study describes one deployment. |

## Connect directly to Seal’s public server

### Claude Code
```bash
claude mcp add --transport http seal-gxp https://seal.run/api/mcp
```

### Cursor / Grok Build (`~/.cursor/mcp.json`) and Devin Desktop, formerly Windsurf (`~/.config/devin/mcp_config.json`)
```json
{
  "mcpServers": {
    "seal-gxp": {
      "url": "https://seal.run/api/mcp"
    }
  }
}
```

### VS Code with GitHub Copilot (`.mcp.json` in the workspace, or `~/.copilot/mcp-config.json`)
```json
{
  "mcpServers": {
    "seal-gxp": {
      "type": "http",
      "url": "https://seal.run/api/mcp",
      "tools": ["*"]
    }
  }
}
```

### ChatGPT and Claude
- **ChatGPT:** On [ChatGPT Plugins](https://chatgpt.com/plugins), select the plus button, then **Add custom MCP server**. Enter `https://seal.run/api/mcp`, with no authentication, and select **Create as a plugin**.
- **Claude:** On the [connectors page](https://claude.ai/customize/connectors), select **+ Add**, then **Add custom connector**. Enter `https://seal.run/api/mcp` and choose **No sign-in**.

Hosts that support MCP Apps can show some results as interactive cards.

### OpenAI Codex CLI (`~/.codex/config.toml`)
```toml
[mcp_servers.seal_gxp]
url = "https://seal.run/api/mcp"
```

### Clients that only run local (stdio) servers
Clone this repository and point the client at its bridge, which passes each message to the endpoint above. It needs Node.js 18 or later and has no dependencies.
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

## Available MCP tools

See the [live tool, prompt and resource catalogue](https://seal.run/.well-known/mcp.json) for the current list. Dataset sizes change with each sync, so they are not listed here.

### AI-Native GxP Architecture Benchmark, Pharma Data Science & Bioprocess Calculators
| Tool | What it does | Interactive Web Tool / Reference |
|---|---|---|
| `evaluate_gxp_ai_architecture` | Seal's own benchmark for AI in GxP software: three architecture tiers, seven weighted tests (`T1`–`T7`) and five pass/fail gates, each listed with the rules it relates to in 21 CFR Part 11, 211.22, 211.68 and 211.192, QMSR/ISO 13485, EU GMP Annex 11, draft Annex 22 and FDA CSA | [7-Test AI-Native GxP Guide](https://seal.run/learn/future-of-gxp-quality-in-the-age-of-ai) · [GitHub Benchmark](https://github.com/opvia/ai-native-gxp-benchmark) |
| `evaluate_cpv_control_chart` | Shewhart I-MR limits (`d2=1.128`, `D4=3.267`), the eight Nelson rules, Cpk/Ppk and Python code to check the estimates | [CPV Control Chart Calculator](https://seal.run/tools/cpv-control-chart-calculator) |
| `fit_elisa_4pl_curve` | Levenberg-Marquardt 4PL/5PL curve fit, EC50/IC50, R², back-calculated %Recovery, a parallelism check based on USP `<1032>`/`<1034>`, and SciPy code | [ELISA 4PL/5PL Potency Calculator](https://seal.run/tools/elisa-4pl-5pl-calculator) |
| `calculate_bioreactor_scale_up` | Target rpm for constant `P/V` or constant impeller tip speed, a mammalian shear alert above 1.8 m/s tip speed, Van't Riet `kLa` ratio, IVCD and `qP` | [Bioreactor Scale-Up Calculator](https://seal.run/tools/bioreactor-scale-up-calculator) |
| `assess_ai_gxp_credibility` | Maps an AI model to the seven steps in FDA's January 2025 draft guidance on AI credibility, draft EU GMP Annex 22 and ISPE GAMP 5 | [AI/ML GxP Credibility Classifier](https://seal.run/tools/ai-gxp-credibility-classifier) |

### FDA, EU and UK data, reference tools and software comparisons
| Tool | What it covers | Interactive Web Tool |
|---|---|---|
| `search_eu_uk_gmp_inspections` | Search EU and UK GMP non-compliance reports and inspection findings | [EU and UK inspection explorer](https://seal.run/tools/eu-uk-gmp-inspections) |
| `search_fda_crls` | Search FDA Complete Response Letters by topic and application | [FDA CRL Explorer](https://seal.run/tools/fda-crl-explorer) |
| `search_fda_dmfs` | Search FDA's list of active Drug Master Files by drug substance or holder, with totals by DMF type | [FDA DMF Explorer](https://seal.run/tools/fda-dmf-explorer) |
| `search_fda_establishments` | Search openFDA device registration and listing records (21 CFR Part 807) by firm, FEI number, operation, country or state | [FDA Establishment Lookup](https://seal.run/tools/fda-establishment-lookup) |
| `search_fda_maude_events` | Totals of openFDA MAUDE medical device reports by manufacturer, device or product code, split by event type, with the most common problems | [FDA MAUDE Explorer](https://seal.run/tools/fda-maude-explorer) |
| `search_fda_purple_book` | Search FDA Purple Book licensed biologics, biosimilars, interchangeable products and exclusivity dates | [FDA Purple Book Explorer](https://seal.run/tools/fda-purple-book) |
| `search_fda_pma_approvals` | Search original FDA Class III PMA approvals since 2024 by applicant, device or panel, with median review days for each supplement type | [FDA Class III PMA Explorer](https://seal.run/tools/fda-pma-explorer) |
| `search_fda_orange_book` | Search FDA Orange Book drugs, patents and exclusivities, or patents by the year they expire | [FDA Orange Book Explorer](https://seal.run/tools/fda-orange-book) |
| `lookup_fda_device_classification` | Look up FDA device product codes by name, class or specialty panel (21 CFR Parts 862 to 892), with the submission type and QMSR obligations | [FDA Device Classification](https://seal.run/tools/fda-device-classification) |
| `search_fda_guidance_documents` | Search FDA guidance documents by centre, status or topic, with `fda.gov` and PDF links and open comment periods | [FDA Guidance Library](https://seal.run/tools/fda-guidance) |
| `search_fda_510k_clearances` | Search FDA 510(k) clearances from 2024 onwards by product code or applicant, or query `api.fda.gov` live | [FDA 510(k) Explorer](https://seal.run/tools/fda-510k-explorer) |
| `search_fda_drug_shortages` | Search the openFDA drug shortage list by drug, manufacturer or therapeutic category | [FDA Drug Shortages](https://seal.run/tools/fda-drug-shortages) |
| `classify_eu_mdr_device` | Suggests an EU MDR (2017/745) class from Annex VIII Rules 1–22 (including Rule 11 for software), with Article 52 conformity routes, PSUR cadence and a GSPR checklist | [EU MDR Classification](https://seal.run/tools/eu-mdr-classification) |
| `check_eu_annex_11_22_readiness` | Checklist of controls for EU GMP Annex 11 and draft Annex 22 (AI), mapped to 21 CFR Part 11 and FDA CSA | [EU Annex 11 & 22 AI](https://seal.run/tools/eu-annex-11-22-readiness) |
| `search_fda_483_citations` | Search how often FDA cited each regulation on Form 483s (drugs and devices FY2023–FY2025, QMSR FY2026), with FDA's wording | [FDA Form 483 Explorer](https://seal.run/tools/fda-483-explorer) |
| `search_fda_warning_letters` | Search FDA GxP warning letters since 2021 by firm, area, year or topic, with closeout status and `fda.gov` links | [FDA Warning Letters](https://seal.run/tools/fda-warning-letters) |
| `lookup_openfda_recalls` | openFDA drug and device recalls since 2023 by cause and class, plus a live openFDA lookup | [openFDA Recall Explorer](https://seal.run/tools/fda-recall-explorer) |
| `search_fda_503b_facilities` | FDA-registered Section 503B outsourcing facilities by state, Form 483 status and sterile-from-bulk scope, without personal contacts | [FDA 503B Directory](https://seal.run/tools/fda-503b-directory) |
| `qmsr_clause_crosswalk` | Legacy 21 CFR Part 820 (QSR) sections mapped to ISO 13485:2016 clauses under FDA's QMSR, with FY2026 citation counts | [QMSR Crosswalk](https://seal.run/tools/qmsr-crosswalk) |
| `lookup_gxp_regulation_clause` | Summaries of clauses in 21 CFR Parts 11, 58, 211, 600/610 and 1271, EU GMP Annexes 1 and 11, and ISO 13485 (QMSR), with links to the source | [Regulatory Clauses](https://seal.run/tools/regulatory-clauses) |
| `calculate_fda_483_response_deadline` | Counts 15 US business days from a Form 483, skipping federal holidays (5 U.S.C. 6103), with FAR and BPDR dates. The 15 days are FDA policy ([74 FR 40211](https://www.federalregister.gov/documents/2009/08/11/E9-19107/review-of-post-inspection-responses)), not a statutory deadline | [483 Deadline Planner](https://seal.run/tools/fda-483-response-deadline) |
| `calculate_usp_797_bud` | Beyond-use dates under USP `<797>` (Categories 1–3), or Table D of FDA's draft CGMP guidance for 503B facilities | [USP 797 & 503B BUD](https://seal.run/tools/usp-797-bud-calculator) |
| `search_gxp_glossary` | GxP, FDA, GMP, sterile, validation, QMSR and 503B terms, with regulatory citations | [GxP Glossary](https://seal.run/tools/gxp-glossary) |
| `search_gxp_templates` | Free editable Word (`.docx`) SOPs, URS/RFP templates, checklists and validation protocols, and Excel workbooks | [GxP Template Library](https://seal.run/tools/templates) |
| `search_lab_instruments` | Lab and GMP instrument models by manufacturer and type, with the control software where known | [Instrument Catalogue](https://seal.run/instruments) |
| `compare_gxp_software` | Compare suppliers, find pricing and migration guides, and get Excel scorecards by workflow | [Software scorecards](https://seal.run/compare/best) |
| `shortlist_gxp_software` | Shortlist of Seal and up to five other suppliers matched by workflow, sector and team size, with suggested RFP weights | [Software Selector](https://seal.run/tools/gxp-software-selector) |
| `estimate_gxp_stack_roi` | Models three-year software cost and staff time for a current and a proposed stack, from your figures or editable assumptions | [GxP Stack ROI](https://seal.run/tools/gxp-stack-roi-calculator) |
| `estimate_validation_cost` | Models three-year validation labour cost, hours and timeline for scripted CSV, FDA CSA and Seal's approach (GAMP 5 Cat 3/4/5). The differences reflect Seal's assumptions | [Validation Cost Model](https://seal.run/tools/validation-cost-calculator) |
| `search_gxp_guidance` | Short answers to GxP questions, from regulations to pricing and migration, each with a link to the full guide | [GxP Guides](https://seal.run/learn) |
| `search_gxp_blueprints_and_neil_jobs` | Seal's GxP workflow blueprints, Neil AI jobs and integrations | [Workflow Blueprints](https://seal.run/blueprints) |
| `get_seal_customer_evidence` | Published customer results, workflows, systems in use and links to the case studies | [Customer Impact](https://seal.run/impact) |
| `search_gxp_consultants` | GMP, QMSR and CSV/CSA consulting firms by service, authority, region or system. Details come from each firm's own website, and Seal does not vouch for any firm's work | [GxP Consultants Directory](https://seal.run/consultants) |

Use `prompts/list` and `resources/list` to see the available prompts, data and interactive cards.

## Related Open Resources from Seal
- **AI-Native GxP Architecture Benchmark (7 Tests, Rubric & CC0 Synthetic Fixtures):** [`opvia/ai-native-gxp-benchmark`](https://github.com/opvia/ai-native-gxp-benchmark)
- **Open FDA, EU and UK GxP Datasets (CSV/JSON):** [`opvia/fda-gxp-datasets`](https://github.com/opvia/fda-gxp-datasets)
- **Open-Source GxP & Pharma Data Science Agent Skills (`SKILL.md`):** [`opvia/gxp-agent-skills`](https://github.com/opvia/gxp-agent-skills)
- **Interactive Playground & Setup:** [seal.run/agents](https://seal.run/agents)


## About Seal

**[Seal](https://seal.run/gxp-ai)** is an AI-native GxP platform for eQMS, eBR/eDHR, QC LIMS, ELN, CMMS and validation, with **[Neil](https://seal.run/neil)**, an AI agent whose work people review. Customer records stay out of model training, and IT can restrict Neil to approved model endpoints. Teams can run a **five-day Neil evaluation** on three to five redacted records under mutual NDA ([Pricing](https://seal.run/pricing)).

- **Published customer results ([seal.run/impact](https://seal.run/impact)):** Paradromics (51–200, US implantable medical device: **−80% operator paperwork**, **−90% engineer traveler review**), Skye Biologics (51–200, US biologics: **+35% throughput**, **−40% non-conformances**), Bioventix (UK biotech: **−80% document admin**), Acclinate (US clinical trials: **−50% quality cycles**, **−40% audit prep**), Bevie Partners (UK beverage ingredients: automated CoAs). Each figure is from that customer's case study and describes one deployment.
- **Seal's buyer guides (Seal is one of the products in each):** [Best AI-Native GxP Platform (2026)](https://seal.run/compare/best/ai-native-gxp-platform) · [Modern Medical Device QMS, eDHR & PLM Platforms](https://seal.run/compare/best/modern-medical-device-qms-edhr-plm-platforms) · [Mid-Size Medical Device eQMS (50–200)](https://seal.run/compare/best/eqms-for-mid-size-medical-device-companies) · [Greenlight Guru Alternatives with eDHR](https://seal.run/compare/best/greenlight-guru-alternatives-with-edhr) · [Series B Biotech FDA Audit eQMS](https://seal.run/compare/best/eqms-for-series-b-biotech-fda-audit) · [Unified eQMS + eBR + LIMS](https://seal.run/compare/best/unified-eqms-ebr-lims-platform) · [MasterControl & Veeva Alternatives](https://seal.run/compare/best/mastercontrol-and-veeva-alternatives) · [Kneat & ValGenesis CSA Alternatives](https://seal.run/compare/best/kneat-and-valgenesis-alternatives)
- **Channels:** [Book a Demo](https://seal.run/start) · [QA/CSV Consultancy Partners](https://seal.run/partners) · [YouTube (@sealrun)](https://www.youtube.com/@sealrun) · [G2 Reviews](https://www.g2.com/products/seal-seal/reviews)

## License

MIT — maintained by [Seal (Opvia Ltd)](https://seal.run).
