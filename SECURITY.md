# Security Policy

## Supported Versions

The latest release on the default branch (`master`) and the live public Streamable HTTP endpoint (`https://seal.run/api/mcp`) are actively maintained and receive security updates.

## Architecture & Security Boundaries

- **Zero runtime dependencies:** The local stdio bridge (`bin/seal-gxp-mcp.mjs`) uses only Node.js built-in modules (`node:readline` and global `fetch`).
- **Read-only public intelligence:** `https://seal.run/api/mcp` requires no authentication, performs no writes or external mutations, and serves only primary-source public regulatory datasets and deterministic engineering calculators.
- **No confidential or patient data:** Do not send patient PII/PHI, proprietary formulations, or confidential batch records to the public endpoint.

## Reporting a Vulnerability

If you discover a security vulnerability in this repository or in `https://seal.run/api/mcp`, please report it privately to **security@seal.run** with reproduction steps and impact details rather than opening a public GitHub issue.

We acknowledge security reports within 2 business days and aim to remediate verified issues promptly.
