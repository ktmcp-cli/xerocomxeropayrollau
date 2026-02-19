# AGENT.md — Xero Payroll AU CLI for AI Agents

## Overview

CLI for Xero Payroll AU API.

## Setup

```bash
xerocomxeropayrollau config set --client-id <id> --client-secret <secret>
xerocomxeropayrollau auth login
```

## Commands

All commands support `--json`:

```bash
xerocomxeropayrollau employees list --json
xerocomxeropayrollau payruns list --json
xerocomxeropayrollau payslips list --payrun-id <id> --json
xerocomxeropayrollau leave list --json
xerocomxeropayrollau timesheets list --json
xerocomxeropayrollau superfunds list --json
```
