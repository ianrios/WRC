---
id: ENG-013
milestone: MS-001
epic: EPIC-000
title: Implement Artifact Index Builder
owner: CTO
department: engineering
status: done
priority: high
requires_approval: true
confidence: 0.0
created: 2026-02-18
updated: 2026-02-18
---

# ENG-013 – Implement Artifact Index Builder

## Problem

Artifacts are parsed (ENG-011) and validated individually (ENG-012), but there is no global index representing relationships between:

- Epics
- Milestones
- Tickets

Dependency rules (ENG-008 DEPENDENCY_ERROR) require awareness of:

- Tickets belonging to milestones
- Milestones belonging to epics
- Open children under parent artifacts

Without a deterministic in-memory index:

- Dependency validation cannot execute
- Transition rules cannot check children
- Cross-artifact reasoning is fragmented

---

## Objective

Implement a deterministic artifact index builder that:

- Consumes validated ParsedArtifact objects
- Constructs a read-only in-memory graph
- Maps relationships between epics, milestones, and tickets
- Enables efficient lookup by ID and parent-child relationships
- Performs no validation, mutation, or side effects

---

## Scope

### In Scope

- Building ID → artifact map
- Building epic → milestones mapping
- Building milestone → tickets mapping
- Detecting duplicate IDs
- Deterministic output structure

### Out of Scope

- Schema validation (ENG-012)
- Permission enforcement (ENG-010)
- Status transition validation (ENG-009)
- File writing (ENG-014)

---

## Required Input

- Array of ParsedArtifact objects that have already passed schema validation

Invalid artifacts must not enter this layer.

---

## Required Output

The builder must return:

```ts
ArtifactIndex {
  byId: Map<string, ParsedArtifact>
  epics: Map<string, ParsedArtifact>
  milestonesByEpic: Map<string, ParsedArtifact[]>
  ticketsByMilestone: Map<string, ParsedArtifact[]>
}
```
Index must be read-only after construction.

---

## Determinism Requirements

- Same input artifacts → identical index structure
- No implicit sorting unless explicitly defined
- No mutation of artifacts
- No inference or correction of relationships

If duplicate IDs are detected:

- Throw deterministic error with code `DUPLICATE_ID`

This is the only allowed hard failure.

---

## Acceptance Criteria

1. Index builds successfully from valid artifacts.
2. Parent-child relationships are correctly mapped.
3. Duplicate IDs cause deterministic failure.
4. No enforcement logic exists in this layer.
5. Unit tests cover:
   - Valid full graph
   - Multiple milestones per epic
   - Multiple tickets per milestone
   - Duplicate ID failure
   - Artifact with missing parent reference (structure only, no validation)

---

## Architectural Position

Filesystem
→ Parser (ENG-011)
→ Schema Validation (ENG-012)
→ Artifact Index (ENG-013)
→ Permission Guard (ENG-010)
→ Status Validator (ENG-009)

Index must remain purely structural.

If enforcement logic appears here, the architecture is drifting.

---

## Dependencies

- ENG-011 – Markdown Frontmatter Parser
- ENG-012 – Schema Validation Engine

---

## Agent Log

(append-only)

### 2026-02-25 – Claude (agent)

- Implemented `src/utils/artifactIndexBuilder.js` with `buildArtifactIndex()` export
- Builds four Maps: `byId`, `epics`, `milestonesByEpic`, `ticketsByMilestone`
- Detects duplicate IDs and throws with `code: 'DUPLICATE_ID'` (only hard failure)
- Returns `Object.freeze()`'d index; child arrays are also frozen
- No validation, mutation, defaults, or side effects — purely structural
- Created `src/utils/artifactIndexBuilder.test.js` with 21 passing tests covering all acceptance criteria:
  - Valid full graph, byId/epics mapping, frozen output
  - Multiple milestones per epic (grouping + separation)
  - Multiple tickets per milestone (grouping + separation)
  - Duplicate ID failure (throws, correct error code, message includes ID, cross-type)
  - Missing parent reference (indexed without inference, no phantom parent nodes created)
  - Determinism (same input → same structure, no input mutation)
  - Integration test against real `.ai/ops/` artifacts (all pass)
- Confidence: 0.98
