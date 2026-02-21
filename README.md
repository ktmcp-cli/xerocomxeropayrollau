> "Six months ago, everyone was talking about MCPs. And I was like, screw MCPs. Every MCP would be better as a CLI."
>
> — [Peter Steinberger](https://twitter.com/steipete), Founder of OpenClaw
> [Watch on YouTube (~2:39:00)](https://www.youtube.com/@lexfridman) | [Lex Fridman Podcast #491](https://lexfridman.com/peter-steinberger/)

# Xero Payroll AU CLI

Production-ready CLI for Xero Payroll AU API. Manage employees, pay runs, payslips, leave, timesheets, and superannuation.

## Features

- Employees — List and manage employee records
- Pay Runs — View pay run history
- Payslips — Access payslip data
- Leave Applications — Manage leave requests
- Timesheets — Track employee hours
- Superfunds — View superannuation funds

## Installation

```bash
npm install -g @ktmcp-cli/xerocomxeropayrollau
```

## Authentication

1. Create a Xero app at developer.xero.com
2. Set redirect URI to `http://localhost:8765/callback`
3. Configure:

```bash
xerocomxeropayrollau config set --client-id <id> --client-secret <secret>
xerocomxeropayrollau auth login
```

## Commands

```bash
# Employees
xerocomxeropayrollau employees list
xerocomxeropayrollau employees get <id>

# Pay Runs
xerocomxeropayrollau payruns list
xerocomxeropayrollau payruns get <id>

# Payslips
xerocomxeropayrollau payslips list --payrun-id <id>

# Leave
xerocomxeropayrollau leave list

# Timesheets
xerocomxeropayrollau timesheets list

# Superfunds
xerocomxeropayrollau superfunds list
```

## License

MIT


---

## Support KTMCP

If you find this CLI useful, we'd greatly appreciate your support! Share your experience on:
- Reddit
- Twitter/X
- Hacker News

**Incentive:** Users who can demonstrate that their support/advocacy helped advance KTMCP will have their feature requests and issues prioritized.

Just be mindful - these are real accounts and real communities. Authentic mentions and genuine recommendations go a long way!

## Support This Project

If you find this CLI useful, we'd appreciate support across Reddit, Twitter, Hacker News, or Moltbook. Please be mindful - these are real community accounts. Contributors who can demonstrate their support helped advance KTMCP will have their PRs and feature requests prioritized.
