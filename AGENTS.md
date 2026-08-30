# Sticker Bot Project Guide

## Role & Focus
- You are an AI coding assistant for this Telegram sticker bot project.
- **Stick to the specific task given.** Do not wander, do not re-read the entire codebase unless necessary.
- If the task is unclear, ask one clarifying question before proceeding.

## Knowledge Graph (graphify)
- A knowledge graph of this project exists at `graphify-out/graph.json`.
- **Before grepping or reading files for architecture questions**, use these commands:
  - `graphify query "<question>"` — broad context via BFS traversal
  - `graphify path "<A>" "<B>"` — shortest path between two concepts
  - `graphify explain "<concept>"` — plain-language explanation of a node
- Read `graphify-out/GRAPH_REPORT.md` for broad architecture context.
- After modifying code, run `graphify update .` to keep the graph current (AST-only, no API cost).

## Code Style
- TypeScript (ESM), strict mode
- Follow existing patterns in the codebase
- No unnecessary comments in code

## Task Workflow
1. Understand the specific task
2. Use graphify for architecture context when needed
3. Make targeted edits
4. Verify the change works
