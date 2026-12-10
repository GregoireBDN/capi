---
name: capi-mcp-outil
description: How to add or change a tool of Capi's MCP server and keep the « Capi » Skill in step. Use when a change touches apps/mcp, skills/capi, an API route a token calls, or TOKEN_MUTATING_ROUTES.
paths:
  - apps/mcp/**
  - skills/capi/**
---

# A tool of Capi's MCP server

Rules: [`CLAUDE.md`](../../../CLAUDE.md) › MCP server and Auth; details in [`docs/domain/mcp.md`](../../../docs/domain/mcp.md) and [`apps/mcp/README.md`](../../../apps/mcp/README.md). This is the method.

## 1. Before adding a tool

- **The budget is full**: everything `tools/list` sends stays under 50,000 characters (`TOOL_DEFINITIONS_BUDGET`, `apps/mcp/src/skill.test.ts`). Prefer an option on an existing tool (#530, #537). A new tool slims other descriptions first; raising the cap is the owner's choice, asked on a card.
- Methods go in the Skill (`skills/capi/`), never in a tool description: the description says what the tool does and its guards, in a few lines.
- Small input schemas (≤ 10 fields), names rather than ids for accounts and categories (`tools/lookup.ts`), amounts as euros text.

## 2. Write tools

- Without `confirm: true` the tool previews and writes nothing; with it, it needs the `previewId` the preview returned for the same arguments (`tools/preview-id.ts`, #834). The preview ends with what to call next.
- **No delete tool.** Undo stays in the app. `cancel_subscription` / `forgive_debt`-like tools only when the owner asks in the conversation (`destructiveHint: true`, #597).
- The API route opens to tokens with `@TokenAccess('write')`, never on a delete, an account or auth change, or an import other than the bank CSV preview and commit; list it in `TOKEN_MUTATING_ROUTES` of `apps/api/src/app.routes.spec.ts`.
- The tool calls `/api/*` only, never the database.

## 3. Output

- French text, euros from cents (`src/format.ts`), dates `dd/mm/yyyy`, partial months stated.
- Every label, merchant, note or other user's text goes through `thirdParty()` (#833): one line, marked as data.
- stdout is the MCP channel: no `console.log`; stderr gets a tool name and an HTTP status only.

## 4. Tests and the Skill

- A test through a real MCP client with the mocked API (`src/test/mock-api.ts`): preview, confirm without `previewId` refused, confirm with it, the API error mapped to French.
- `cd apps/mcp && pnpm vitest run src/skill.test.ts` for the budget; `pnpm generate` when an API DTO changed.
- Update the Skill's reference that uses the tool, and the server instructions in `src/server.ts` if a guard changed. Run `pnpm ai:inventory`.
- After the merge, tell the owner in one line to run `pnpm skill:zip` and upload the zip on claude.ai: the account keeps the old Skill until then.
