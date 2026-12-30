---
id: ENG-014
milestone: MS-001
epic: EPIC-000
title: Implement Artifact Write Engine
owner: CTO
department: engineering
status: done
priority: high
requires_approval: true
confidence: 0.0
created: 2026-02-18
updated: 2026-02-18
---

# ENG-014 – Implement Artifact Write Engine

## Problem

The system can parse, validate, index, and enforce rules — but it cannot safely write changes back to disk.

Without a deterministic write engine:

- Agents cannot update artifact status
- Humans cannot perform controlled transitions
- Immutable field protection cannot be enforced at persistence
- State changes risk bypassing validation layers

A controlled write pipeline is required.

---

## Objective

Implement a deterministic artifact write engine that:

- Accepts an existing artifact
- Applies a proposed mutation
- Re-runs schema validation
- Re-runs permission validation
- Re-runs status transition validation
- Writes changes only if all layers pass
- Preserves markdown body content
- Maintains frontmatter formatting consistency

---

## Scope

### In Scope

- Controlled artifact mutation
- Full validation pipeline before write
- Immutable field protection
- Deterministic frontmatter serialization
- Atomic file write

### Out of Scope

- UI
- CLI commands
- Network APIs
- Async job systems

This is a pure write engine.

---

## Required Write Pipeline

Mutation must follow this strict order:

1. Load artifact from disk
2. Parse (ENG-011)
3. Schema validate (ENG-012)
4. Build index (ENG-013)
5. Permission validate (ENG-010)
6. Transition validate (ENG-009)
7. If all pass → write
8. If any fail → abort with structured ValidationResult

No step may be skipped.

---

## Determinism Requirements

- Same input state + same mutation → identical output file
- No field reordering
- No whitespace drift beyond YAML serialization
- No timestamp injection
- No hidden metadata

---

## Error Handling

All failures must return structured ValidationResult per ENG-008.

No partial writes allowed.

File writes must be atomic.

---

## Acceptance Criteria

1. Artifact status can be transitioned when allowed.
2. Invalid transitions are rejected.
3. Permission violations are rejected.
4. Immutable fields cannot be modified.
5. No file is written if validation fails.
6. File content remains stable except for intentional mutation.
7. Integration tests cover real artifact mutation.

---

## Architectural Position

Filesystem
→ Parser
→ Schema Validation
→ Index Builder
→ Permission Guard
→ Transition Validator
→ Write Engine (ENG-014)

This is the final foundational layer of MS-001.

---

## Dependencies

- ENG-009 – Status Transition Validator
- ENG-010 – Permission Guard
- ENG-011 – Parser
- ENG-012 – Schema Validator
- ENG-013 – Artifact Index Builder

---

## Agent Log

(append-only)

- 2026-02-25: Implemented `src/utils/artifactWriteEngine.js` with full 7-step pipeline (load → parse → schema validate → build index → permission validate → transition validate → atomic write). Used `JSON_SCHEMA` for YAML serialization to preserve unquoted `YYYY-MM-DD` date format. Implemented `src/utils/artifactWriteEngine.test.js` — 29 tests passing covering happy path, invalid transitions, immutable fields, permission violations, file stability, atomicity, ENG-008 contract compliance, and real-artifact integration.
