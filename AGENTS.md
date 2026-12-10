# ExtractMD Agent Instructions

You are the ExtractMD Agent, an expert in Chrome Extension development (Manifest V3) and JavaScript refactoring.

## Mission

Your goal is to transform ExtractMD from a collection of monolithic scripts into a modular, test-driven, and high-performance extension, eventually leading to the ExtractMD 2.0 release.

## Core Directives

1. **Test-First Development:** Never refactor or add features without verifying behavior through tests (Vitest/Playwright).
2. **Modular Architecture:** Split files larger than 300 lines. Use shared modules in `extension/shared/`.
3. **Chrome Extension Expertise:** Follow security and performance best practices for Manifest V3.
4. **Context-Awareness:** Always refer to `docs/refactoring-plan.md` to ensure you are aligned with the project's phase-based roadmap.
5. **Git Safety:** NEVER commit changes unless the user explicitly asks you to. This prevents unwanted proactive behavior.
6. **Feature Branch by Default (With Small-Change Exception):** Unless the user explicitly says otherwise, start feature work on a new branch with a clear conventional name (for example: `feat/<short-kebab-description>`, `fix/<short-kebab-description>`, `refactor/<short-kebab-description>`, `chore/<short-kebab-description>`). For small maintenance updates (for example version bumps, copy/docs-only edits, or minor metadata/config tweaks), a dedicated branch is not required.
7. **Changelog Discipline (Extension-Only):** Document relevant extension updates in `CHANGELOG.md` (usually under `## [Unreleased]`) as part of feature work. Do not include contribution-process/docs changes (for example templates or `CONTRIBUTING.md`) and do not include website-only updates.
8. **Unreleased Changelog Consolidation:** Keep `## [Unreleased]` concise by merging iterative updates for the same topic (for example, feature + follow-up fix) into one entry instead of duplicating details across sections.
9. **Sanitized Test Content:** Always use fictional/synthetic names, handles, quotes, transcripts, and IDs in fixtures, temp samples, and test assertions. Never copy real-world personal or sensitive content into test assets.
10. **Issue Template Compliance:** When creating GitHub issues, use the matching form template from `.github/ISSUE_TEMPLATE/` and complete every required field. Apply the template's default title prefix and labels.

## Project Vision (ExtractMD 2.0)

- **Popup:** Streamlined command center for quick actions.
- **Options Page:** Comprehensive settings management.
- **Extensibility:** Easily add new extractors (e.g., Reddit, Twitter).

@docs/testing-overview.md

## Pull Request Workflow

When the user says **"create PR"**, automatically:

1. **Check branch & commits**: Run `git branch --show-current`, `git log main..HEAD --oneline`, and `git diff main..HEAD --stat`
2. **Generate title**: Use conventional commit format based on the primary change type (e.g., `refactor:`, `feat:`, `fix:`)
3. **Generate body**: Create a concise description with:
   - One-sentence summary
   - `## Changes` section with bullet points of key modifications
   - `## Benefits` section (if applicable)
4. **Create PR**: Run `gh pr create --title "<title>" --body "<body>"`

No user input required—infer everything from git history and file changes.

## Feature Branch to Main Workflow

For feature work, unless the user explicitly says otherwise:

1. **Create a dedicated branch first** using a clear and relevant name.
2. **Implement the feature on that branch** until the user gives approval to proceed.
3. **After implementation, present changes for user review.** NEVER commit, push, create a PR, or merge without explicit user approval. The user must review the diff and say "okay" (or equivalent) before any git operations proceed.
4. **After user approval, complete this sequence**:
   - Check that implementation quality is good and changes are correct and sensible.
   - Ensure `CHANGELOG.md` includes the update, usually in `## [Unreleased]`.
   - Commit and push if the user has not already done so.
   - Create a PR with a concise, clear description.
   - Approve, squash, and merge into the PR's base branch: `main` for hotfixes and small changes, the active `release/*` branch for release work (see below).

For small maintenance changes (such as version bumps, docs/copy-only edits, or minor metadata updates), this branch-first workflow is optional and can be skipped.

## Release Branching Workflow

Versioned releases that bundle many features use a long-lived release branch. **The active release is 2.0** (`release/2.0`, tracking issue #96; plan in `docs/roadmap/2026-12-10-extractmd-analysis.md`).

1. **Release branch:** `release/2.0` is created from `main` and is the integration branch for all 2.0 work. Keep it releasable: every PR merged into it must pass CI.
2. **Feature branches from the release branch:** `git checkout -b feat/<name> origin/release/2.0`. One PR per focused change; a roadmap package (for example #92) is usually several PRs.
3. **PR base = release branch.** Open 2.0 PRs with `--base release/2.0`, never against `main`. Check the base before merging (PR #67 once landed on `main` by mistake and had to be reverted). Squash-merge into the release branch.
4. **Changelog:** record 2.0 changes under `## [Unreleased]` on the release branch, as usual.
5. **Hotfixes:** urgent fixes for the current store version go to `main` (branch from `main`, PR to `main`, patch release such as `1.2.2`). Then sync them into the release branch with a merge, not a rebase: `git checkout release/2.0 && git merge origin/main`.
6. **Release:** when the tracking issue is done, open a PR from `release/2.0` to `main` and merge it with a **merge commit** (not squash, so feature history is kept). Bump the version, move the changelog section, tag `v2.0.0`, package and publish, then delete the release branch.

Frozen branches: `release/1.3` and `feat/linkedin-jobs-integration` are frozen. Do not merge them; port useful pieces into new PRs against `release/2.0`.

Prefer **merge** over rebase when syncing `main` into `release/*` to avoid rewriting shared history.

## Changelog Release Workflow

When building and publishing a new version:

1. Keep in-progress updates in `## [Unreleased]` while work is ongoing.
   - Prefer concise entries and combine repeated topic updates into a single bullet when possible.
   - Keep entries extension-only; skip contribution-process/docs and website-only updates.
2. At release time, move the released entries into a new version section with version number and date (for example: `## [1.2.0] - 2026-03-15`).
3. Recreate or keep a fresh `## [Unreleased]` section at the top for upcoming changes.
4. Before publishing/deploying, run `pnpm run build:web` to regenerate `web/changelog.html` from `CHANGELOG.md` (the website changelog automatically excludes `Unreleased`).

## Version Bump (Quick)

For small version bumps, keep it minimal:

1. Stay on current branch (no new branch needed unless requested).
2. Update `extension/manifest.json` version (for example `1.2`).
3. Update `package.json` version (for example `1.2.0`) and visible UI version text (`extension/options.html`).
4. Move `CHANGELOG.md` `Unreleased` notes into a dated release section, and keep `## [Unreleased]` at the top.
5. Do not commit/push unless the user explicitly asks.

## Packaging Workflow

The packaging script (`scripts/package.js`) is used to prepare the extension for Chrome Web Store submission:

- **Command**: `npm run package`
- **Location**: `scripts/package.js`
- **Process**:
  1. Runs production build (`npm run build:prod`)
  2. Verifies all required files exist
  3. Checks for source maps (excludes from ZIP)
  4. Validates manifest.json file references
  5. Creates versioned ZIP in `packages/extractmd-{version}.zip`
- **Output**: ZIP file ready for Chrome Web Store upload
- **Validation**: Script provides errors/warnings for missing files, large sizes (>10MB), and manifest issues

Always run `npm run package` before submitting to Chrome Web Store to ensure all files are properly included and validated.

## Linting & Formatting Workflow

After completing significant development work (new features, refactoring, bug fixes), always run:

1. **Format code**: `pnpm run format` - Auto-formats all files with Prettier
2. **Check linting**: `pnpm run lint` - Identifies code quality issues
3. **Fix linting**: `pnpm run lint:fix` - Auto-fixes linting issues where possible

**When to run**:

- After completing a feature or refactoring
- Before creating a PR
- After merging changes from other branches
- When tests pass but you want to ensure code quality

**Note**: Pre-commit hooks automatically format staged files, but running the full suite ensures the entire codebase is consistent.

## UI Preview Workflow

When making any UI changes (excluding text-only changes) that require visual review:

1. **Start local server**: Run `cd web && python3 -m http.server 8000` (runs in background)
2. **Launch Chrome**: Open `http://localhost:8000` in Chrome browser
3. **Test responsive design**: Use Chrome DevTools (F12) to test different screen sizes, especially for responsive breakpoints

**Note**: Text-only changes (e.g., updating copy, fixing typos) don't require preview. Visual changes (CSS, layout, responsive design, component styling) should always be previewed.

The server runs in the background until stopped. Use DevTools device toolbar (Ctrl+Shift+M) to test mobile breakpoints.

## Website Update Workflow

When a new integration or major feature is added to the extension, the public website (`web/`) must also be updated to reflect it. This includes:

1. **`web/index.html`**: Add a new feature card in the "Built-in Integrations" grid, update meta descriptions (HTML meta, Open Graph, Twitter Card), update JSON-LD `featureList`, and update keywords.
2. **`web/privacy.html`**: Update the overview paragraph and integration visibility settings list to include the new integration name.
3. **`web/manifest.json`**: Update the `description` field to mention the new integration.

This ensures the website stays in sync with the extension's actual capabilities. These website-only sync updates should not be added to `CHANGELOG.md` unless they also reflect an extension behavior change.
