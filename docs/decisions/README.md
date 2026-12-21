# Decisions and documented differences

This folder records choices that later work relies on, and every place where the port deliberately behaves differently from upstream Beautiful UI at `d89776f`. The settled decisions in the migration plan's "Decisions made" table are not repeated here.

## When to write one

- A choice another issue will build on: an API shape, a build or test convention, a naming rule.
- A behavior fix: the port corrects upstream behavior that loses or misreports data the host needs, loses focus, leaves a control without an accessible name or fails the automated accessibility check.
- A documented difference: a visual, timing or behavior gap from upstream that stays, with the reason.
- A test baseline that differs from what the reference produces.

Never change a screenshot or expected result only to make CI pass. Fix the cause, or record the difference here.

## How to write one

1. Copy the template below into a new file named `NNNN-short-title.md`, numbered one above the highest existing file.
2. Keep it short. Link the issue, the test case and the upstream source line.
3. Commit it with the change it describes.

A record is not edited after it merges, except to mark it superseded. A later decision that replaces it gets a new number and names the record it supersedes.

## Template

```markdown
# NNNN · Title

- **Status:** accepted | superseded by NNNN
- **Date:** YYYY-MM-DD
- **Issue:** #N
- **Kind:** decision | fix | documented difference

## Context

What needed deciding, or what upstream does. For a fix or difference, the case ID
and the upstream behavior, with a link to the source at d89776f.

## Decision

What the port does instead, or what was chosen.

## Rationale

Why, and which alternatives were rejected.

## Regression check

The test, case ID or command that keeps this true.
```
