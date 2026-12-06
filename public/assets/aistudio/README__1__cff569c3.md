# WebVanguard v2.0 — Principal Engineering, Audit & Remediation Skill

**Positioning:** Principal/Distinguished-level engineering judgment for AI-generated/vibe-coded and conventional websites/web apps. Built to audit, improve, repair, secure, and verify without inventing scope or introducing unnecessary complexity.

## What's materially stronger in v2.0

- Principal-level reasoning loop: first principles, abstraction, decomposition, pattern recognition, algorithmic, causal, systems, adversarial and counterfactual thinking.
- Evidence ledger: facts, observations, assumptions, hypotheses and unknowns are separated; confidence never disguises severity.
- Feature engineering: user-problem validation, acceptance criteria, value/effort/risk/dependency trade-offs, smallest useful scope, experiment and removal logic.
- Clean-code and code repair: cohesion/coupling, contracts, state ownership, error semantics, async/concurrency, dependency gates, behavior-preserving refactoring and root-cause protocol.
- Risk engineering: STRIDE prompts, severity/likelihood/blast radius/reversibility, risk tiers, approval boundaries, backups, migrations, canaries, rollback and operational readiness.
- Deeper QA: tests mapped from requirements/findings to observable evidence, security/accessibility/performance regression and truthful NOT TESTED labels.
- Platform-specific guides for Firebase, Supabase, React, Next.js, Vite, plain HTML/JS and third-party API integrations.
- Skill evaluation pack: 12 realistic scenarios and a scoring rubric. These are evaluation fixtures, not claims that a benchmark was executed.

## Package contents

```text
WEBVANGUARD_SKILL/
├── SKILL.md
├── ACTIVATION-PROMPT.md
├── README.md
├── CHANGELOG.md
├── references/
│   ├── principal-thinking-framework.md
│   ├── feature-improvement-and-prioritization.md
│   ├── code-quality-and-remediation.md
│   ├── risk-and-change-management.md
│   ├── audit-matrix.md
│   ├── platform-specific-checks.md
│   ├── testing-and-verification-strategy.md
│   ├── audit-checklists.md
│   └── report-template.md
└── evals/
    ├── evals.json
    └── SCORING-RUBRIC.md
```

## How to use

1. Install/import the skill folder in an agent environment that supports `SKILL.md`-style skills. Keep the folder name and `SKILL.md` together.
2. For a fast one-off, copy `ACTIVATION-PROMPT.md` into your coding agent.
3. For a read-only audit, say: `Use WebVanguard in AUDIT-ONLY mode. Do not change files.`
4. For a repair, say: `Use WebVanguard in AUDIT-AND-REPAIR mode. Fix only confirmed P0/P1 findings first, preserve existing design and run regression tests.`
5. For feature decisions, say: `Use WebVanguard FEATURE-STRATEGY mode. Challenge the feature ideas and recommend the smallest useful scope.`
6. For launch review, say: `Use WebVanguard LAUNCH-READINESS mode. Return a verdict bounded by tested coverage and list residual risks.`

The skill does not install Playwright, Lighthouse, axe, scanners, provider SDKs, or grant repository/browser/cloud access. The agent needs those tools and authorized credentials where applicable. Never paste secrets into prompts.

## Evidence and standards references

Reviewed 6 December 2026. Standards and docs evolve; verify current official versions when a task depends on a changing requirement.

- [OWASP Application Security Verification Standard (ASVS)](https://owasp.org/www-project-application-security-verification-standard/) — stable v5.0.0 release.
- [OWASP Top 10](https://owasp.org/www-project-top-ten/) — current release shown as 2025.
- [NIST SP 800-218 Secure Software Development Framework](https://csrc.nist.gov/pubs/sp/800/218/final) — secure software development practices.
- [Playwright Best Practices](https://playwright.dev/docs/best-practices) — user-visible behavior, isolated tests and resilient locators.
- [Web Vitals](https://web.dev/articles/vitals) — Core Web Vitals thresholds and field measurement at the 75th percentile.
- [WCAG 2.2](https://www.w3.org/TR/WCAG22/) — accessibility success criteria.
- [Anthropic Skill Creator guide](https://github.com/anthropics/skills/blob/main/skills/skill-creator/SKILL.md) — progressive disclosure, clear metadata and iterative scenario evaluation for SKILL.md-style assets.

## Important limitations

- “Principal/Distinguished-level” describes the reasoning standard, not a certification or guarantee.
- No checklist proves absence of vulnerabilities. An audit is bounded by authorization, access, test coverage, environment, and available evidence.
- The eval prompts and rubric are provided for testing; they have not been run as a controlled benchmark in this package build.
- This is not a formal penetration test, legal/compliance certification, or guarantee of production readiness.
