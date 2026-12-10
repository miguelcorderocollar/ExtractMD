# ExtractMD analysis and roadmap (snapshot, 2026-12-10)

> **Snapshot document.** This is the state of the codebase at `main` @ `4f5163e` (v1.2.1) on 2026-12-10. File paths, line numbers and sizes refer to that commit and will drift. Treat it as a historical reference and decision record, not as living documentation. Proposed issues listed below were **not** filed unless stated.

## Owner decisions (2026-12-10)

Answers to the "Open questions" at the end of this document:

| #   | Question                 | Decision                                                                                                                                                                 |
| --- | ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1   | Page access model        | **Keep the floating button on every page.** It is the main entry point. Go with **Option A**: a tiny loader content script, with the heavy extractor injected on demand. |
| 2   | Main user                | Both: **paste into ChatGPT/Claude** and **save to notes**. Webhook/API "send somewhere else" is wanted, but later (Phase 4).                                             |
| 3   | Default header           | **Markdown header stays the default**; add an option for YAML frontmatter.                                                                                               |
| 4   | History                  | **No.** Don't build it.                                                                                                                                                  |
| 5   | `release/1.3` / LinkedIn | **Freeze** `release/1.3`; salvage useful pieces into the new pipeline and redo them properly.                                                                            |
| 6   | Next integrations        | **None needed now.** Future idea: make extractors **modular so users can add their own** (future issue).                                                                 |
| 7   | i18n                     | Support multiple languages **if it is cheap to build**.                                                                                                                  |
| 8   | Token counts             | **One lightweight, model-neutral estimate** everywhere; drop `gpt-tokenizer`.                                                                                            |
| 9   | Browsers                 | **Chrome first.** Firefox only if it is easy; not a focus.                                                                                                               |
| 10  | Usage counters           | **Keep them.** The owner values them; move to local storage or reword the privacy policy (issue 15), but do not remove them.                                             |
| 11  | Release automation       | **Yes, automate Chrome Web Store upload from CI** if possible (new issue 20).                                                                                            |

### Changes to the plan from these decisions

- Issue 13 (popup preview) uses the model-neutral estimate only; no lazy exact tokenizer.
- Issue 14 (permissions) is decided: Option A.
- Issue 11 (header): Markdown default, YAML as an option.
- History is dropped from Phase 5.
- New issue 20: automate Chrome Web Store publishing from CI.
- New issue 21: **remove the Hacker News front-page integration; keep only item (comments) pages.** The owner never uses the front-page mode.
- New future issue 22: user-defined / pluggable extractors.

---

## Filed issues (2026-12-10)

The proposed issues below were bundled into a 2.0 roadmap and filed as packages. The tracking issue is **#96**.

| Package                                           | Issue | Covers proposed issues                                                             |
| ------------------------------------------------- | ----- | ---------------------------------------------------------------------------------- |
| Tracking: ExtractMD 2.0 roadmap                   | #96   | all                                                                                |
| Routing and delivery bugs                         | #89   | 2, 3, 4, 5                                                                         |
| Slim content script and cleanup                   | #90   | 1, 19, 21                                                                          |
| Chrome Web Store publishing from CI               | #87   | 20                                                                                 |
| Test foundation (bench, fixtures, E2E, types, CI) | #91   | 8, 10, 18                                                                          |
| Shared pipeline and page controller               | #92   | 6, 7, 9 (observer part), 16 (thread model)                                         |
| Loader script, shadow DOM, privacy wording        | #93   | 9 (UI part), 14, 15                                                                |
| LLM-context features                              | #94   | 11, 12, 13                                                                         |
| Polish: accessibility, i18n, onboarding           | #95   | section 3                                                                          |
| Not filed (after 2.0)                             | —     | 17 (webhook redo), 22 (user-defined extractors), 16 (new Reddit/GitHub extractors) |

---

# ExtractMD: improvement game plan (proposal for review)

This is a read-only analysis of `main` at `4f5163e` (v1.2.1), done 2026-12-10. I also checked the branches `release/1.3` and `feat/linkedin-jobs-integration`, the scratch v2 lab, and the six `~/.cursor/plans/extractmd_*.plan.md` files.

---

## Executive summary

ExtractMD works and ships, and its split into popup, options page, Web Components and shared defaults is reasonable. The problems are underneath:

- Six extractors each re-implement the same steps: copy or download, token count, usage counter, button state and page observer. Their behaviour has drifted apart.
- Every tab loads a 2.8 MB content script, and nearly all of it is a tokenizer.
- Many tests check jsdom or their own mocks rather than the extension's code.

**Top 5 recommendations:**

1. **Take the tokenizer out of the content script.** `dist/content.js` is 2.84 MB minified, and 2.76 MB of that is `gpt-tokenizer`. Every tab parses it.
2. **Build one shared extraction pipeline:** each extractor says whether it matches and returns a result, and a single `deliver()` handles the output. Make v2 the shared engine and fold `articles.js` into it. Do this before any new feature, before the API redo, and before merging `release/1.3`.
3. **Add a quality benchmark to the repo.** Use invented test pages with expected `.md` outputs, plus a real-page corpus that stays out of git, and report metrics in CI. This turns output quality into numbers and replaces the tests that only check themselves.
4. **Decide how the extension gets page access.** Either keep the always-on button (content script on every site, made as small as possible), or go on-demand (`activeTab` + `scripting`, no host permissions). Then add a context menu, copy-selection, and a metadata header (optionally YAML frontmatter).
5. **Redo send-to-API on top of the pipeline.** Keep secrets and network calls only in the service worker, and ask for permission per endpoint. Add types gradually with JSDoc + `checkJs` rather than a big-bang TypeScript rewrite.

---

## 1. Architecture and refactor assessment

### What is fine and should stay

- **The build:** esbuild producing three IIFE bundles (`build.js`, 71 lines) is fast and simple. There is no need for Vite or Webpack.
- **Central settings defaults:** `shared/defaults.js` holds `DEFAULTS` and `SETTING_SCHEMA`. `shared/storage.js:29` removes a key when it goes back to its default, which saves sync quota.
- **The X integration is the best-built part of the repo.** `content/x.js` (155 lines) is a thin coordinator over the `x/` submodules, uses the shared `copyHandler.js`, and is tested against real HTML fixtures. It is the model for the other extractors.
- **The options page Web Components** (`shared/components/setting-*.js`) and their tests check real behaviour.
- **Button positions per domain** are kept in `chrome.storage.local` rather than sync (`FloatingButton.js:98-146`), which is correct.

### What a modern rewrite would do differently

| #   | Problem                                                                                                                                                                                                                                                                                                                                                                              | Evidence                                                                                                                                                                                                                                              |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A1  | **The output pipeline is copy-pasted across 5 extractors.** Each one separately reads settings, chooses copy or download, checks the token threshold, counts usage, runs jump-to-domain and close-tab, and manages the button. `copyHandler.js` (88 lines) was written to share this, but **only `x.js:38` uses it**.                                                                | `articles.js:19-187`, `universal.js:103-209`, `hackernews.js:19-130`, `youtube.js:113-160`. Tokens are counted separately in `articles.js:120`, `hackernews.js:51,108`, `youtube.js:127`, `universal.js:174`, `copyHandler.js:41` and `utils.js:217`. |
| A2  | **The copies have drifted.** The popup's Download button sets a global flag (`content.js:124`), but only `universal.js:166` reads it. On YouTube, Hacker News, article and X pages, Download silently copies instead.                                                                                                                                                                | Search for `__extractmd_force_download`                                                                                                                                                                                                               |
| A3  | **Settings are read ad hoc.** More than 40 storage reads repeat their own default values, which can drift from `DEFAULTS`. One click can read storage 3–4 times (`articles.js:27`, `:96`, then `getSettings()` at `:166`).                                                                                                                                                           | Search for `chrome.storage.sync.get(`                                                                                                                                                                                                                 |
| A4  | **Site routing matches substrings.** `hostname.includes('x.com')` is also true for `dropbox.com`, `netflix.com`, `box.com` and `xbox.com`. Those sites are treated as X, so the button is removed and **extraction is disabled**.                                                                                                                                                    | `content.js:38`, `content.js:60`                                                                                                                                                                                                                      |
| A5  | **Hiding the button doesn't stick on YouTube, X or Hacker News.** The ignore list is skipped when the site has an enabled integration, so the button comes back after the next in-page navigation.                                                                                                                                                                                   | `content.js:36-45`                                                                                                                                                                                                                                    |
| A6  | **Up to 4 page-wide DOM observers run at once.** The article one runs a full `article` query on every DOM change with no delay. None are removed when an in-page navigation switches modules, so the article and universal observers can both stay alive.                                                                                                                            | `content.js:245`, `articles.js:396-402`, `universal.js:317-330`, `youtube.js:290`, `x.js:139`                                                                                                                                                         |
| A7  | **There are two Markdown converters besides Turndown.** The hand-written one in `articles.js:193-250` **drops every link**, writes inline code as triple backticks on one line, and flattens lists and quotes. The one in `utils.js:232`, used for Hacker News, is regex-based. A test locks in the broken code output: `markdown.test.js:50` expects `'```console.log("test")```'`. | As cited                                                                                                                                                                                                                                              |
| A8  | **Modules talk through `window.*` globals** (`copyExtractMD`, `__extractmd_domain_ignored`, `__extractmd_force_download`, `hideExtractMDForDomain`), with a 100 ms timer to clear one of them (`content.js:135`).                                                                                                                                                                    | `content.js`, `background.js:142-158`                                                                                                                                                                                                                 |
| A9  | **The floating button (727 lines) is styled inline in the page's own DOM.** There is no shadow DOM, so the website's CSS can break it. Notifications work the same way (`utils.js:128-200`), and their API inserts strings as HTML.                                                                                                                                                  | `FloatingButton.js:272-380`, `utils.js:190`                                                                                                                                                                                                           |
| A10 | **Dead code is kept alive only by tests.** The `setButton*` helpers in `utils.js:254-290` are used only by `utils.test.js`. The "preserve code blocks" setting is shown to users (`options.html:562`) and read (`universal.js:120`) but **does nothing**.                                                                                                                            | As cited                                                                                                                                                                                                                                              |
| A11 | **Popup and options modules are near-copies.** `domainIgnore`, `importExport` and `accordion` differ by about 4 lines each; `integrationVisibility`, `kpi` and `settings` are partial forks.                                                                                                                                                                                         | Compare `popup/X.js` with `options/X.js`                                                                                                                                                                                                              |
| A12 | **Keyboard shortcuts have two code paths.** One goes through the manifest and `background.js`. The other is a hard-coded key listener on every page (`content.js:223-241`). It ignores shortcuts the user rebinds, and it blocks Ctrl+Shift+H on every website.                                                                                                                      | As cited                                                                                                                                                                                                                                              |
| A13 | **The build rewrites a tracked source file.** `scripts/prepare-manifest.js` edits icon paths in `extension/manifest.json` in place. That is how commit `9f9e486` committed the local-build icon paths by accident.                                                                                                                                                                   | `prepare-manifest.js:69-73`, commit `9f9e486`                                                                                                                                                                                                         |
| A14 | **Hacker News quote markers probably pile up with depth.** Each reply level appears to get 1, then 3, then 6, then 10 `>` characters, which wastes tokens and looks wrong. I got this from reading the code; a fixture test should confirm it.                                                                                                                                       | `hackernews.js:209-222`                                                                                                                                                                                                                               |

### File size, process and documentation gaps

- **Files over the 300-line limit in AGENTS.md:** `FloatingButton.js` (727), `articles.js` (410), `options/settings.js` (405), `youtube.js` (364), `welcome-modal.js` (363), `hackernews.js` (352), `universal.js` (341), `utils.js` (310). Also `options.html` (867) and `options.css` (912).
- **Documents that don't exist:**
  - `AGENTS.md` points to `docs/refactoring-plan.md` and `@docs/testing-overview.md`; neither exists (the second was deleted in `0e6a202`).
  - `CONTRIBUTING.md` and the 1.0.0 changelog promise Playwright end-to-end tests, but there is no `tests/e2e` folder and no Playwright dependency (also removed in `0e6a202`).
- **The Cursor plans are mostly history.**
  - The 2.0, UI redesign and testing plans are marked completed.
  - The refactoring plan is marked all-pending, but most of it was done. What's really left is getting every extractor to use the shared copy handler, plus the end-to-end tests.
  - Nothing below re-proposes finished plan items.

### Test quality

The 328 passing tests are a mixed signal.

- **Useful tests:**
  - `youtube.test.js`
  - `x.test.js`
  - `shared/components/*`
  - `theme-manager`
  - `storage.test.js`
  - `defaults.test.js`
- **Tests that only check themselves:** much of `content/universal.test.js` (353 lines) checks jsdom or the mock rather than the extension:
  - `:61-93` checks that jsdom can find `<main>`.
  - `:96-138` counts `<ul>` elements.
  - `:282-325` makes the mock return a value, then checks the mock returned it.
  - `performUniversalCopy` and `findMainContent` are never run.
- **Tests that lock in bugs:** `markdown.test.js:48-51`, which expects the broken inline code.
- **Tests for dead code:** the `setButton*` tests in `utils.test.js`.
- **Volume over value:** `FloatingButton.test.js` is 984 lines for a 727-line component.
- **Not tested at all:**
  - the routing in `content.js` (where bug A4 lives)
  - the Hacker News extractor
  - the article copy path
  - the built extension in a real browser
  - any measure of output quality

---

## 2. Extraction quality beyond universal-markdown-v2

**How the rest of the app should build on v2:** v2 should become the single HTML-to-Markdown engine. I recommend two layers:

- **`core/engine`** is v2: give it a root element and options, and it returns Markdown.
- **Site adapters** do only three things: pick the root element, run a list of cleanup rules on the page, and supply metadata. YouTube transcripts, Hacker News threads and X posts keep custom renderers, because their output isn't converted page HTML.
- **`articles.js` stops being a converter.** Article mode becomes the engine with the root set to the `<article>` element, and the hand-written converter is deleted. That fixes the dropped links for free.

| Opportunity                                                                                                                   | Value for LLM use | Recommendation                                                                                                                                                                                                                     |
| ----------------------------------------------------------------------------------------------------------------------------- | ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Metadata header:** title, canonical URL, author, publish and update dates, site name, language, reading time or token count | ★★★★★             | Read it from the canonical link, Open Graph and `article:*` tags, JSON-LD and `<time>`. It replaces today's per-extractor `# title / **URL:**` lines. Offer a simple header (today's look) or YAML frontmatter.                    |
| **Copy only the selected text**                                                                                               | ★★★★★             | The most valuable item on this list. The engine already accepts a root, so pass it the selection. Trigger it from the context menu, from the shortcut when text is selected, and from the popup.                                   |
| **Token count, budget and trimming**                                                                                          | ★★★★              | Show the count in a preview and offer "fit to N tokens": drop images, then links, then trailing sections; or keep the start and end; or headings only. Use a cheap estimate on the page and the exact tokenizer only in the popup. |
| **Split into parts**                                                                                                          | ★★★               | Split at headings into parts of N tokens, labelled "Part 1/3", with a click to copy the next part.                                                                                                                                 |
| **Smarter main-content detection**                                                                                            | ★★★★              | Improve v2's root picking with text density, link density and paragraph counts. Prefer that to importing Mozilla Readability (about 90 KB). Let the benchmark decide.                                                              |
| **Lazy-loaded and single-page-app content**                                                                                   | ★★★★              | Wait until the page stops changing (capped at about 2 s). Resolve lazy-image attributes, expand collapsed `<details>` sections in the copy, and only scroll to load more when the user asks.                                       |
| **Comment threads:** Reddit, GitHub issues and PRs, Discourse                                                                 | ★★★★              | Build one thread model (author, time, score, body, replies) with one compact, token-cheap renderer. Each site then only maps its page to the model. Reddit and GitHub are the most-requested sources.                              |
| **Documentation sites with lots of code** (Docusaurus, MkDocs, Sphinx, Mintlify, ReadTheDocs)                                 | ★★★★              | v2 covers most of it. Add cleanup rules: keep and label every code-tab variant, turn callout boxes into `> **Note:**`, and strip copy buttons and line numbers.                                                                    |
| **Per-site cleanup rules**                                                                                                    | ★★★★              | A built-in JSON rule list (match, root, remove, keep) that users can override later. Today the only custom selector is global.                                                                                                     |
| **Math** (KaTeX or MathJax to `$…$`)                                                                                          | ★★★               | Cheap, because the TeX source is already in the page. Helps Wikipedia and arXiv.                                                                                                                                                   |
| **Footnotes** (`[^n]` with definitions at the end)                                                                            | ★★                | Nice for Wikipedia and blogs; low priority.                                                                                                                                                                                        |
| **Export several tabs into one file**                                                                                         | ★★★               | A good research-bundle feature. Needs tab and scripting access, so do it after the pipeline and the permissions decision.                                                                                                          |
| **Whole-site crawl**                                                                                                          | ★                 | I'd say no. It needs broad permissions and duplicates tools like Firecrawl. At most, much later, "export the docs sidebar".                                                                                                        |
| **PDF pages**                                                                                                                 | ★★                | Extensions can't read Chrome's built-in PDF viewer, so this means fetching the file and parsing it with pdf.js (about 1 MB). Expensive; defer unless your usage says otherwise.                                                    |

---

## 3. Quality of life and UX

- **Popup:**
  - Add a **preview**: the first ~40 lines, the token count, and live toggles for header, images and links, then Copy or Download.
  - The preview is also where trimming and splitting would live.
  - Move the usage counters out of the popup into options; they are vanity data.
- **Context menu.** This needs the `contextMenus` permission but no host access. Items:
  - "Copy page as Markdown"
  - "Copy selection as Markdown"
  - later, "Copy link target as Markdown"

  This also makes the floating button optional.

- **Keyboard shortcuts:**
  - Keep only the manifest shortcuts and delete the per-page key listener (A12).
  - Add a third shortcut for copying the selection.
  - Show the current shortcuts in options and link to `chrome://extensions/shortcuts`.
- **Output templates:**
  - Use one template for every extractor, with placeholders such as frontmatter, title, URL and content.
  - Include a preset that wraps the output in `<document source=…>` tags for prompts.
  - The API redo should share the same template engine.
  - Don't add separate templates per extractor.
- **History:**
  - Keep the last N extractions in local storage and let the popup re-copy them.
  - Make it opt-in for privacy.
  - It needs your call, because you removed `lastExtraction` in 1.2.0 as noise.
- **Jump to a chat site after copying:**
  - The default is still `https://chat.openai.com/` (`defaults.js:44`); the current domain is `chatgpt.com`.
  - Offer presets: ChatGPT, Claude, Gemini, Perplexity, or a custom URL.
- **Onboarding:** the welcome modal exists. A three-step "try it on this page" with a shortcut hint would help, but it's low priority.
- **Accessibility:**
  - `popup.html` and `options.html` have no `aria-*` attributes at all.
  - The floating button has a role and label, but notifications aren't announced to screen readers.
  - Run an accessibility check (axe) in the end-to-end tests.
- **Translations:**
  - There is no `_locales` folder.
  - Moving the strings out is mechanical but touches every UI file, so only do it if you want non-English users (question 7).
  - At minimum, translate the store name and description.

### Send-to-API: why it was reverted, and what a clean redo looks like

**Why it was reverted.** The revert was a branch fix, not a rejection of the work:

- PR #67 landed on `main` at 19:53 on 2026-03-20 (commit `9f9e486`).
- It was reverted at 19:55:08 (`344c8f5`).
- 16 seconds later, PR #68 merged the same work into `release/1.3` (`6646207`).

The work still lives on `release/1.3`, which is 66 files and about +5.8k/−0.9k lines away from `main`. `feat/linkedin-jobs-integration` is built on top of it.

**Problems in that implementation:**

1. **It touched every extractor:** about +283 lines in articles, +211 in YouTube, +231 in universal, +168 in Hacker News and +97 in X. That happened because there is no shared pipeline, and it is the strongest argument for building one first.
2. **Secrets reach the content script.** `content/handlers/apiHandler.js` reads the API secrets from storage and builds the request on the page side. It then sends the finished request to `dispatchApiRequest` in the background (`background.js:55-90`), which will fetch any URL with any headers and has access to every site. Secrets should never leave the service worker, and the background should only accept a profile ID plus the extracted variables.
3. **It contradicts the privacy policy.** `docs/privacy-policy.md:16,51,95` says no content is ever sent to external servers. Sending to user-configured endpoints needs a clear disclosure and a store-listing update.
4. **Hard-coded Notion example profiles** (`shared/api/constants.js` on that branch) bloat the core code.

**A clean redo, after the pipeline exists:**

- `deliver(result, target)`, where the target is clipboard, download, or `webhook:<profileId>`.
- Profiles are stored without secrets. Secrets live in local storage and are only read by the service worker.
- The service worker renders the request from the template. The branch's approach of parsing the JSON first and then filling in values is safe and worth keeping.
- When a profile is saved, the extension asks for permission to reach that endpoint's site only. If you choose on-demand access in question 1, broad site access can go away entirely.
- It ships as one generic Webhook target, with a preview of the payload and a "Send test" button. Notion and Obsidian become documented templates rather than code.

---

## 4. Reliability, security and privacy

| Topic                                     | Today                                                                                                                                                                                                                                                                                                                 | Recommendation                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| ----------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Site access**                           | The extension asks for access to every site and injects its content script into every page at load (`manifest.json:6-17`). The Chrome Web Store warning reads "Read and change all your data on all websites".                                                                                                        | **Your decision (question 1).** _Option A, keep the button everywhere:_ shrink the content script to a small loader (under 30 KB) that decides whether to show the button and loads the real extractor on click. The separate host permission can then go. _Option B, privacy-first:_ no content script; `activeTab` + `scripting` only; triggers are the popup, the shortcuts and the context menu; showing the button on every site becomes an opt-in that asks for extra permission. |
| **`scripting` permission**                | Only used to call `window.copyExtractMD` (`background.js:110-139`), although the content script already listens for messages.                                                                                                                                                                                         | Option A: send a message instead. Option B: `scripting` becomes the main path.                                                                                                                                                                                                                                                                                                                                                                                                          |
| **`clipboardWrite` permission**           | Needed for the fallback copy method (`utils.js:62-69`).                                                                                                                                                                                                                                                               | Keep it.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| **Script size on every page**             | 2.84 MB parsed on every tab.                                                                                                                                                                                                                                                                                          | Fix it (issue 1). A reviewer is also likely to ask why such a large script runs on every page.                                                                                                                                                                                                                                                                                                                                                                                          |
| **Isolation from page styles**            | Button and notifications sit in the page's own DOM at z-index 10000–10001.                                                                                                                                                                                                                                            | Put all injected UI inside a closed shadow DOM.                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| **Notification text inserted as HTML**    | `showNotification(message)` takes HTML (`utils.js:190`). Article headings are escaped (`articles.js:252`), but it's easy to get wrong.                                                                                                                                                                                | Change the API to plain title and detail text.                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| **Error handling**                        | Inconsistent: empty catches with generic messages (`articles.js:176`), YouTube sometimes throws and sometimes notifies (`youtube.js:60-66`), and message replies aren't checked for errors.                                                                                                                           | Let `deliver()` own a typed error with a code and a user-facing message. Keep the last 20 errors in local storage, shown in options with a "Copy diagnostics" button for bug reports. Never send them automatically.                                                                                                                                                                                                                                                                    |
| **Usage counters and the privacy policy** | The counters live in **synced** storage (`storage.js:61`), so they sync to the user's Google account, while the policy says they're stored locally (`privacy-policy.md:120`). Line 74 says the extension doesn't automatically access browsing data, but the content script reads every page to decide on the button. | Move the counters to local storage, or say they sync. Reword line 74 accurately: the page is inspected locally to decide whether to show the button, and nothing leaves the device. Keep having no remote telemetry; it's a selling point.                                                                                                                                                                                                                                              |
| **Content Security Policy**               | Uses the Manifest V3 default; no remote code.                                                                                                                                                                                                                                                                         | Fine. Keep it that way, and never evaluate templates as code.                                                                                                                                                                                                                                                                                                                                                                                                                           |
| **Chrome Web Store compliance**           | Single purpose is fine. The all-sites justification and the privacy text need to stay accurate, and the API feature changes the data-disclosure answers.                                                                                                                                                              | Re-check `docs/store-listing.md` whenever permissions or network features change. Add a checklist to the output of `scripts/package.js`.                                                                                                                                                                                                                                                                                                                                                |

---

## 5. Developer experience

- **TypeScript:**
  - **Do:** add `// @ts-check` with JSDoc comments, plus `tsc --noEmit` with `checkJs` and `@types/chrome` in CI.
    - Start with `shared/` and the new pipeline types (the extraction result, the extractor interface, and a settings type derived from `DEFAULTS`).
    - esbuild already compiles `.ts`, so files can be renamed one at a time once they pass.
  - **Don't:**
    - rename everything at once
    - switch build tools
    - add a UI framework such as React or Lit to the options page (the Web Components are fine)
    - add a state-management library (the state already lives in Chrome storage with change events)
  - **Cost:** about 1–2 days of setup, then incremental.
  - **Payoff:** it catches mistyped setting keys and wrong message shapes.
- **Tests:**
  - Give every extractor tests that run a fixture page and compare the result to an expected `.md` file. Replace the self-checking universal tests, and delete the dead `setButton*` tests.
  - Add one small Playwright suite (under 10 tests) that loads the _built_ extension in Chromium against local fixture pages, triggers copies, reads the clipboard, and runs in CI. It catches routing, permission and bundling bugs that unit tests can't.
- **Quality benchmark.** The seed is `scratch/.../lab/compare.cjs`. Commit it as `bench/` with:
  - **invented, sanitised fixture pages** in the repo, as AGENTS.md rule 9 requires: a docs page with tabbed code, a news article with author and structured data, a wiki page with tables, math and footnotes, a forum thread, a single-page-app shell, and cookie banners
  - **a real-page corpus that is never committed:** URLs in `bench/urls.txt` are fetched into an ignored `.cache/` folder, so third-party pages stay out of git
  - **the existing metrics:** tokens, headings, code blocks with and without language, tables, relative links, boilerplate, and embedded images
  - **a comparison against the expected outputs,** plus an optional comparison with cached Firecrawl output
  - `pnpm bench` prints a table, and CI fails on regressions beyond a tolerance (for example, 10% more tokens or one fewer language-tagged code block).
- **CI.** Today it builds, runs the tests, then runs them again for coverage (`ci.yml`). Add lint, format check, type check, the benchmark and the end-to-end tests, and run the tests once.
- **Releases:**
  - A version tag should package the zip, attach it to a GitHub release, and create the changelog section.
  - Uploading to the Chrome Web Store from CI is optional and needs your secrets.
  - The manifest should be generated into `dist/` instead of edited in place (A13).
  - Also, a fresh `pnpm install` currently creates an untracked `pnpm-workspace.yaml` asking about esbuild; committing that setting fixes it.

---

## Findings table

| #   | Area              | Evidence (file:line)                                                                                                                | Problem                                                                                      | Proposed fix                                                                             | Effort | Impact | Risk                                             |
| --- | ----------------- | ----------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- | ------ | ------ | ------------------------------------------------ |
| F1  | Performance       | `dist/content.js` 2.84 MB, 2.76 MB of it `gpt-tokenizer`; imported in 6 content files                                               | Every tab parses ~2.8 MB on load                                                             | Estimate tokens on the page; load the exact tokenizer only in the popup                  | S      | 5      | Low                                              |
| F2  | Bug               | `content.js:38,60`                                                                                                                  | `includes('x.com')` matches dropbox.com, netflix.com and others, disabling extraction there  | Exact or suffix host matching in one site registry                                       | S      | 4      | Low                                              |
| F3  | Bug               | `content.js:124`; only `universal.js:166` reads the flag                                                                            | Popup Download copies instead on YouTube, HN, article and X pages                            | Pass "force download" through `deliver()`; remove the global flag                        | S      | 3      | Low                                              |
| F4  | Bug               | `content.js:36-45`                                                                                                                  | Ignore list skipped on YouTube, HN and X while their integration is on                       | Apply the ignore list everywhere; keep integration toggles separate                      | S      | 3      | Low                                              |
| F5  | Quality           | `articles.js:193-250`                                                                                                               | Article mode drops all links, breaks inline code, flattens lists and quotes                  | Delete the converter; article mode uses the v2 engine                                    | M      | 5      | Medium (output changes; the benchmark covers it) |
| F6  | Architecture      | `articles.js:19-187`, `universal.js:103-209`, `hackernews.js:19-130`, `youtube.js:113-160`; `copyHandler.js` used only at `x.js:38` | 5 copies of the output pipeline, already drifting (F3)                                       | Shared `core/` pipeline: registry, extraction result, `deliver()`                        | M      | 5      | Medium                                           |
| F7  | Performance / bug | `articles.js:396`, `universal.js:317`, `content.js:245`, `youtube.js:290`, `x.js:139`                                               | Up to 4 page-wide observers; the article one has no delay; none removed on navigation        | One controller with one delayed observer and navigation hooks; modules mount and unmount | M      | 4      | Medium                                           |
| F8  | Quality           | `hackernews.js:209-222`, `utils.js:232`                                                                                             | Quote markers likely pile up with depth; regex converter loses formatting                    | Thread model with a compact renderer; comment bodies through the v2 engine               | M      | 3      | Low                                              |
| F9  | Dead code         | `utils.js:254-290`, `universal.js:120`, `options.html:562`                                                                          | Unused `setButton*`; the "preserve code blocks" setting does nothing                         | Delete; remove the setting (v2 always fences code) and clean up storage                  | S      | 2      | Low                                              |
| F10 | Security          | `release/1.3`: `content/handlers/apiHandler.js`, `background.js:55-90`                                                              | Secrets read in the content script; the background fetches anything it's sent                | Redo: secrets and request building only in the service worker                            | M      | 4      | Medium                                           |
| F11 | Privacy           | `privacy-policy.md:74,120`, `storage.js:61`                                                                                         | Policy says "stored locally" but counters sync; "doesn't automatically access" is inaccurate | Move counters to local storage or reword; precise wording                                | S      | 3      | Low                                              |
| F12 | Permissions       | `manifest.json:6-17`                                                                                                                | Access to all sites plus a content script everywhere; `scripting` used for one call          | Small loader with on-click loading, or the `activeTab` model (question 1)                | M–L    | 4      | Medium                                           |
| F13 | UI isolation      | `FloatingButton.js:272-380`, `utils.js:128-200`                                                                                     | Inline styles in the page DOM; notifications take HTML                                       | Shadow DOM; plain-text notification API                                                  | M      | 3      | Low                                              |
| F14 | Shortcuts         | `content.js:223-241`, `manifest.json:33-48`                                                                                         | Second shortcut path ignores rebinding and blocks Ctrl+Shift+H on every site                 | Remove the page listener; manifest shortcuts only                                        | S      | 2      | Low                                              |
| F15 | Build             | `scripts/prepare-manifest.js:69-73`; commit `9f9e486`                                                                               | Build edits the tracked manifest; local icons were committed once                            | Generate the manifest into `dist/`; package from a staging folder                        | S      | 2      | Low                                              |
| F16 | Tests             | `universal.test.js:61-138,282-325`; `markdown.test.js:48-51`; no `tests/e2e`                                                        | Self-checking tests, tests that lock in bugs, no end-to-end tests despite the docs           | Fixture-to-expected-output tests, a Playwright smoke suite, delete the rest              | M      | 4      | Low                                              |
| F17 | Docs              | `AGENTS.md` points to missing `docs/refactoring-plan.md` and `docs/testing-overview.md`; `CONTRIBUTING.md` mentions Playwright      | Agents and contributors are misled                                                           | Write short `docs/architecture.md` and `docs/testing.md`; fix the references             | S      | 3      | Low                                              |
| F18 | Duplicated UI     | `popup/*` vs `options/*` (domainIgnore, importExport, accordion are near-identical)                                                 | Forked modules                                                                               | Move them to `shared/ui/`                                                                | S      | 2      | Low                                              |
| F19 | File size         | 8 JS files over 300 lines (FloatingButton is 727)                                                                                   | Breaks the repo's own rule; hard for agents to work on                                       | Split them as part of F6, F7 and F13, not as a separate task                             | —      | 2      | —                                                |
| F20 | Stale default     | `defaults.js:44` uses `chat.openai.com`                                                                                             | Outdated URL                                                                                 | Preset list (ChatGPT, Claude, Gemini, custom)                                            | S      | 2      | Low                                              |
| F21 | CI                | `.github/workflows/ci.yml`                                                                                                          | Tests run twice; no lint, format, type or benchmark checks                                   | One test run plus lint, format check, type check, benchmark and end-to-end               | S      | 3      | Low                                              |
| F22 | Branches          | `release/1.3` (+5.8k/−0.9k, 66 files) and `feat/linkedin-jobs-integration` have diverged                                            | The pipeline refactor on `main` will conflict heavily with them                              | Decide their fate before Phase 1 (question 5)                                            | —      | 4      | High if ignored                                  |

---

## Phased roadmap

🤖 means an AI agent can do it with the issue as its brief. 👤 means it needs your product decision first.

### Phase 0: Quick wins and accurate docs (about 1 week, all 🤖, one small PR each off `main`)

1. F1: tokenizer out of the content script.
2. F2: exact host matching.
3. F3: popup Download on every integration.
4. F4: ignore list everywhere.
5. F14: remove the page shortcut listener.
6. F9: remove dead code.
7. F15: generate the manifest.
8. F17: make AGENTS.md and CONTRIBUTING.md accurate.
9. F21: CI cleanup.
10. F20: chat-site presets. 👤 You pick the list, which is trivial.

Every item ships on its own, and only the bug fixes change behaviour.

### Phase 1: Foundation (2–3 weeks; 🤖, with you reviewing the interfaces)

This phase needs F1 from Phase 0 and the v2 PR merged.

1. **Benchmark and expected-output tests first** (F16, part 1), so every refactor after it is measured.
2. **The shared pipeline** (F6), migrating one extractor per PR in this order:
   1. universal (on v2)
   2. article (F5; deletes the hand-written converter)
   3. Hacker News (F8)
   4. YouTube
   5. X

   Each PR keeps the expected outputs unchanged, or changes them deliberately and shows the diff.

3. **One page controller** (F7), with the floating button moved into shadow DOM (F13).
4. **JSDoc type checking** for `shared/` and `core/`.
5. **Playwright smoke tests** on the built extension (F16, part 2).

The extension stays shippable throughout: each migration is its own releasable PR, and old code is deleted only in the PR that replaces it.

### Phase 2: Permissions and loading model (1–2 weeks; 👤 answer question 1 first)

- Implement Option A (small loader that loads the extractor on click) or Option B (`activeTab` only, with an opt-in permission for the always-on button) (F12).
- Fix the privacy wording (F11) and update the store listing.

### Phase 3: Features for LLM use (3–4 weeks; mostly 🤖 after 👤 format decisions)

This phase builds on Phase 1.

- 👤 Choose the metadata header or frontmatter format and the template placeholders (question 3).
- Copy selection, the context menu, and a "copy selection" shortcut.
- Popup preview with token count, budget trimming, and copy-in-parts.
- Per-site cleanup rules, documentation-site rules, and math.
- The thread model, then Reddit and GitHub issue/PR extractors (👤 confirm priorities in question 6).
- Multi-tab export (after question 1, since it touches permissions).

### Phase 4: Send-to webhook redo (2 weeks; 👤 answer question 5)

This phase builds on `deliver()` from Phase 1 and the permissions model from Phase 2.

- Secrets only in the service worker, per-endpoint permission, one generic webhook target with templates, and updated privacy policy and store disclosures (F10).
- Reuse the template code (`shared/api/template.js`) and UI ideas from `release/1.3`, but don't merge that branch as-is.

### Phase 5: Polish (ongoing)

- Accessibility check (axe) in the end-to-end tests.
- 👤 Translations (question 7).
- Release automation and store upload.
- 👤 History (question 4).
- Optionally convert `core/` to `.ts` files.
- Waiting for single-page apps to finish loading.
- PDF support, only if usage justifies it.

### What not to do

- No long-lived rewrite branch.
- No framework migration.
- No Readability import unless the benchmark shows it wins.
- No crawl feature.
- No per-extractor templates or extra settings for every extractor; new output options go in the one shared template.
- Don't merge `release/1.3` into `main` before the pipeline exists.

---

## Proposed GitHub issues (not created; ready to paste)

The repo turns off blank issues (`blank_issues_enabled: false`) and offers two forms:

- **Feature request:** title prefix `[Feature]: `, label `enhancement`. Fields: Feature Category, Problem or Use Case, Proposed Solution, Alternatives Considered (optional), Impact, Additional Context.
- **Bug report:** title prefix `[Bug]: `, label `bug`. Fields: Version, Browser, Browser Version, Operating System, Integration, Bug Description, Steps to Reproduce, Expected, Actual.

Notes on the issues below:

- **Labels:** the forms only apply `enhancement` or `bug`. Extra labels such as `area:*`, `phase:*` and `agent-ready` are suggestions; create them only if you want them.
- **Bug details:** the required version, browser and OS fields on the bug issues come from code review. Please confirm them in a real browser before filing.
- **Estimates:** S is a day or less, M is 2–5 days, L is more than a week.

---

### 1. `[Feature]: Remove gpt-tokenizer from the content script bundle`

- **Labels:** `enhancement` (suggested: `area:performance`, `phase:0`, `agent-ready`)
- **Feature Category:** Performance
- **Problem or Use Case:** `extension/dist/content.js` is 2.84 MB minified, and 2.76 MB of that is `gpt-tokenizer`. It is injected into every page, so every tab pays the loading and memory cost even when the user never extracts. The tokenizer is imported in `articles.js`, `hackernews.js`, `youtube.js`, `universal.js`, `handlers/copyHandler.js` and `utils.js`.
- **Proposed Solution:**
  - Add `shared/tokens.js` with an `estimateTokens(text)` estimate for the threshold check and notifications on the page.
  - Count tokens exactly only where the number is shown precisely (the popup preview), and load the tokenizer there only when needed.
- **Alternatives Considered:**
  - Loading the tokenizer on demand inside the content script. Classic content scripts can't use dynamic `import()` without extra work.
  - A smaller tokenizer package.
- **Impact:** High (significant improvement for most users)
- **Additional Context:** Measure with `npx esbuild extension/content.js --bundle --minify --metafile`.
- **Acceptance criteria:**
  - The production `dist/content.js` is under 150 KB.
  - The token-threshold download and the token notification still work; the threshold uses the estimate, and the docs say so.
  - A unit test shows the estimate is within ±15% of `gpt-tokenizer` on the fixtures.
  - The changelog is updated.
- **Estimate:** S

### 2. `[Bug]: Extraction disabled on any domain containing "x.com" (dropbox.com, netflix.com, …)`

- **Labels:** `bug` (suggested: `phase:0`, `agent-ready`)
- **ExtractMD Version:** 1.2.1
- **Browser:** Chrome, latest (this bug is in the code, not browser-specific)
- **Operating System:** any (pick Linux)
- **Integration:** Universal Extractor
- **Bug Description:** `content.js:38` and `content.js:60` use `hostname.includes('x.com')`, so sites like `www.dropbox.com`, `www.netflix.com` and `app.box.com` are treated as X. They aren't X post pages, so the button is removed and extraction is turned off.
- **Steps to Reproduce:**
  1. Open `https://www.dropbox.com/` (or any `*box.com` page with text).
  2. Click Extract in the popup.
  3. See "No extraction function available" and no floating button.
- **Expected:** Universal extraction is available.
- **Actual:** Extraction is disabled.
- **Additional Context:**
  - `youtube.com` and `ycombinator.com` use the same pattern, at lower risk.
  - Fix with a check that the host equals the domain or ends with `.` plus the domain.
  - Unit-test the routing.
- **Acceptance criteria:**
  - Host matching is exact or suffix-based.
  - A table-driven test covers x.com, twitter.com, mobile.x.com, dropbox.com, netflix.com, youtube.com, m.youtube.com and news.ycombinator.com.
- **Estimate:** S

### 3. `[Bug]: Popup "Download" copies instead of downloading on YouTube, HN, Article and X pages`

- **Labels:** `bug` (suggested: `phase:0`, `agent-ready`)
- **ExtractMD Version:** 1.2.1
- **Browser:** Chrome
- **Operating System:** any
- **Integration:** Popup / Settings
- **Bug Description:** The popup asks for a forced download, and `content.js:124` sets a global flag for it, but only `universal.js:166` reads that flag.
- **Steps to Reproduce:**
  1. Open a YouTube video that has a transcript.
  2. Open the popup and click Download.
- **Expected:** A `.md` file downloads.
- **Actual:** The transcript is copied to the clipboard.
- **Acceptance criteria:**
  - "Force download" is passed as an argument to each extractor, or to the shared `deliver()` once issue 6 lands.
  - The global flag and its reset timer are removed.
  - Each integration has a test.
- **Estimate:** S

### 4. `[Bug]: Hiding the button on youtube.com / x.com / HN doesn't persist`

- **Labels:** `bug` (suggested: `phase:0`)
- **ExtractMD Version:** 1.2.1
- **Integration:** YouTube
- **Bug Description:** `content.js:36-45` skips the ignore list when the site has an enabled integration. Ctrl+Shift+H hides the button only until the next in-page navigation.
- **Steps to Reproduce:**
  1. Open a YouTube video and press Ctrl+Shift+H.
  2. Click another video.
- **Expected:** The button stays hidden on youtube.com.
- **Actual:** The button comes back.
- **Acceptance criteria:**
  - The ignore list applies to every site; integration toggles only choose which extractor runs.
  - A test covers it.
- **Estimate:** S
- **Note:** 👤 Confirm this wasn't intended.

### 5. `[Feature]: Commands-only keyboard shortcuts (remove page keydown listener)`

- **Labels:** `enhancement` (suggested: `phase:0`, `agent-ready`)
- **Feature Category:** Keyboard Shortcuts
- **Problem or Use Case:** `content.js:223-241` hard-codes Ctrl/Cmd+Shift+E and H on every page, on top of the manifest shortcuts. Rebinding them in `chrome://extensions/shortcuts` doesn't turn the hard-coded keys off, and Ctrl+Shift+H is blocked on every website.
- **Proposed Solution:**
  - Remove the page listener.
  - `background.js` sends a message to the tab instead of injecting a script that calls a window function.
  - Show the current shortcuts in options.
- **Impact:** Medium
- **Acceptance criteria:**
  - Shortcuts work only through the manifest.
  - Rebinding works.
  - Options shows the live shortcuts and links to the shortcuts page.
- **Estimate:** S

### 6. `[Feature]: Shared extraction pipeline (Extractor registry → ExtractionResult → deliver())`

- **Labels:** `enhancement` (suggested: `area:architecture`, `phase:1`)
- **Feature Category:** Developer Experience
- **Problem or Use Case:** Five extractors repeat the same steps: reading settings, copy or download, the token threshold, usage counting, post-copy actions, the busy flag and button state. The copies are:
  - `articles.js:19-187`
  - `universal.js:103-209`
  - `hackernews.js:19-130`
  - `youtube.js:113-160`
  - `x.js`, through `copyHandler`

  This caused bugs like issue 3. It's also why the API feature had to touch every extractor (+990 lines on `release/1.3`).

- **Proposed Solution:**
  - Add `extension/core/` containing:
    - an extractor interface: an ID, a `match` check, and an `extract` function that returns title, URL, Markdown, metadata and kind
    - a site registry (with the exact host matching from issue 2)
    - `deliver(result, {target, forceDownload})`
    - a typed error with a code and a user-facing message
  - Migrate one extractor per PR.
  - Remove `window.copyExtractMD` and the other globals.
- **Alternatives Considered:** Keep extending `copyHandler.js`. It's the right starting point: generalise it rather than start over.
- **Impact:** High
- **Acceptance criteria:**
  - All 5 extractors are registered.
  - No extractor touches the clipboard, downloads, usage counters or storage directly.
  - The expected-output tests (issue 8) only change where intended.
  - Each migration PR can ship on its own.
- **Estimate:** L (5 PRs, each S or M)

### 7. `[Feature]: Article extraction uses the universal v2 engine (fix dropped links and code)`

- **Labels:** `enhancement` (suggested: `area:extraction`, `phase:1`)
- **Feature Category:** Extraction Quality
- **Problem or Use Case:** The converter in `articles.js:193-250` drops every link, writes code as triple backticks on one line, and flattens nested lists and quotes. `markdown.test.js:48-51` expects the broken code output.
- **Proposed Solution:**
  - Article mode becomes the v2 engine with the chosen `<article>` as root (longest or all).
  - Delete `nodeToMarkdown` and its tests, and replace them with fixture tests.
- **Impact:** High
- **Acceptance criteria:**
  - Article fixtures keep links, language-tagged code blocks and nested lists.
  - "Only longest article" still works.
  - The benchmark shows no more than 10% token growth.
- **Estimate:** M
- **Depends on:** the v2 PR and issue 8.

### 8. `[Feature]: Extraction quality benchmark harness + golden fixtures`

- **Labels:** `enhancement` (suggested: `area:testing`, `phase:1`, `agent-ready`)
- **Feature Category:** Developer Experience
- **Problem or Use Case:** Quality regressions can't be seen. Several tests check jsdom or their own mocks rather than output (`tests/unit/content/universal.test.js:61-138,282-325`).
- **Proposed Solution:**
  - Add `bench/`, based on the scratch `compare.cjs`, measuring tokens, headings, code blocks, language-tagged code blocks, tables, relative links, embedded images and boilerplate.
  - Add invented, sanitised fixture pages in `tests/fixtures/pages/*.html`, each with an `*.expected.md`.
  - Fetch a real-page corpus from `bench/urls.txt` into an ignored `.cache/bench/`.
  - `pnpm bench` prints a table, and CI fails on regressions past a threshold.
  - Replace the self-checking tests.
- **Alternatives Considered:** Snapshot tests only, with no metrics.
- **Impact:** High
- **Acceptance criteria:**
  - At least 8 fixtures: a docs page with code tabs, a news article with structured data, a wiki page with a table and math, a forum thread, cookie banners, and a single-page-app shell.
  - Metrics appear in CI.
  - No third-party page content is committed.
- **Estimate:** M

### 9. `[Feature]: Single page controller (one observer, mount/unmount, shadow-DOM button)`

- **Labels:** `enhancement` (suggested: `area:architecture`, `phase:1`)
- **Feature Category:** Performance
- **Problem or Use Case:**
  - Up to 4 page-wide DOM observers run per page: `content.js:245`, `articles.js:396` (with no delay), `universal.js:317`, `youtube.js:290` and `x.js:139`. None are removed on in-page navigation.
  - The floating button (727 lines) and the notifications sit in the page's own DOM with inline styles, so the website's CSS can break them.
- **Proposed Solution:**
  - Add `core/controller.js` with one delayed observer plus URL-change detection; the active extractor gets `mount()` and `unmount()`.
  - Render the button and notifications in a closed shadow DOM.
  - Notifications take plain text only.
  - Split the button into view, drag and state files, each under 300 lines.
- **Impact:** Medium
- **Acceptance criteria:**
  - At most one observer is active.
  - Navigating article → universal → article leaves exactly one button.
  - The existing button behaviour tests pass after adapting them.
- **Estimate:** M

### 10. `[Feature]: Playwright smoke E2E on the built extension`

- **Labels:** `enhancement` (suggested: `area:testing`, `phase:1`, `agent-ready`)
- **Feature Category:** Developer Experience
- **Problem or Use Case:** `CONTRIBUTING.md` and the 1.0.0 changelog promise end-to-end tests, but `tests/e2e` and Playwright were removed in `0e6a202`. Unit tests can't see routing, permission or bundling bugs like issues 2 and 3.
- **Proposed Solution:**
  - Load `extension/` into Chromium.
  - Serve local fixture pages.
  - Trigger copies from the popup and from the shortcut.
  - Check the clipboard contents.
  - Keep it under 10 tests, running in CI.
- **Impact:** Medium
- **Acceptance criteria:** `pnpm test:e2e` passes locally and in CI, covering universal, article, a YouTube-like transcript, a Hacker News thread, popup Download, and the domain ignore list.
- **Estimate:** M

### 11. `[Feature]: Metadata header with optional YAML frontmatter (shared output template)`

- **Labels:** `enhancement` (suggested: `area:extraction`, `phase:3`). 👤 Needs your format decision.
- **Feature Category:** Extraction Quality
- **Problem or Use Case:** Each extractor writes its own header:
  - `# title / **URL:**` for articles and universal
  - `**Video URL:**` for YouTube
  - something else again for Hacker News and X

  None include the canonical URL, author, date, site or language, which matter when an LLM needs to cite or ground its answer.

- **Proposed Solution:**
  - `metadata.js` reads the canonical link, Open Graph and `article:*` tags, structured data and `<time>`.
  - One output template with presets:
    - Simple (today's look)
    - YAML frontmatter
    - wrapped in `<document source="…">` tags
  - It applies to every extractor through `deliver()`.
- **Impact:** High
- **Acceptance criteria:**
  - Fixtures show the correct fields.
  - The preset can be chosen in options.
  - The default output doesn't change unless you decide otherwise.
- **Estimate:** M
- **Depends on:** issue 6.

### 12. `[Feature]: Copy selection as Markdown + context menu`

- **Labels:** `enhancement` (suggested: `phase:3`, `agent-ready`)
- **Feature Category:** User Interface
- **Problem or Use Case:** Users often want only part of a page. Today it's all or nothing, and the only triggers are the floating button, the popup and the shortcut.
- **Proposed Solution:**
  - Add context-menu items "Copy page as Markdown" and "Copy selection as Markdown" (needs the `contextMenus` permission).
  - Add a "copy selection" shortcut.
  - Convert the selected content with the v2 engine, using absolute URLs.
- **Impact:** High
- **Acceptance criteria:**
  - A selection that spans a code block and a list produces correct Markdown.
  - The menu appears only when enabled.
  - End-to-end tests cover it.
- **Estimate:** M
- **Depends on:** issue 6.

### 13. `[Feature]: Popup preview with token count, budget trimming and chunked copy`

- **Labels:** `enhancement` (suggested: `phase:3`). 👤 Needs your UX sign-off.
- **Feature Category:** User Interface
- **Problem or Use Case:** Users can't see what will be copied or whether it fits a model's context window. Today the token threshold only switches copy to download.
- **Proposed Solution:**
  - The popup gets the extraction result and shows the first ~40 lines and an exact token count, loading the tokenizer only in the popup.
  - Quick toggles for header, images and links.
  - "Fit to N tokens": drop images, then links, then trailing sections.
  - "Copy in parts", split at headings.
- **Impact:** High
- **Acceptance criteria:**
  - The preview appears within 300 ms on the fixtures.
  - Trimmed output is at or under the budget.
  - Parts split at headings and are labelled "Part i/n".
- **Estimate:** L
- **Depends on:** issues 1 and 6.

### 14. `[Feature]: Permission and injection model: minimal loader or activeTab-only`

- **Labels:** `enhancement` (suggested: `area:security`, `phase:2`). 👤 Needs your answer to question 1.
- **Feature Category:** Performance
- **Problem or Use Case:** `manifest.json` asks for access to all sites and injects a content script into every page. The store warning reads "Read and change all your data on all websites". `scripting` is used only to call a window function.
- **Proposed Solution:** One of:
  - **(A)** Keep a content-script loader under 30 KB for the button and routing; load the extractor on demand and drop the separate host permission.
  - **(B)** Drop the content script and use `activeTab` + `scripting`; showing the button on every site becomes an opt-in that asks for extra permission.
- **Impact:** High
- **Acceptance criteria:**
  - The chosen model is implemented.
  - The permission change is documented.
  - The store listing and privacy policy are updated.
  - End-to-end tests pass.
- **Estimate:** M for A, L for B

### 15. `[Feature]: Privacy and KPI storage accuracy`

- **Labels:** `enhancement` (suggested: `phase:2`, `agent-ready`)
- **Feature Category:** Settings / Configuration
- **Problem or Use Case:**
  - The usage counters live in synced storage (`shared/storage.js:61`), but `docs/privacy-policy.md:120` says they're stored locally.
  - Line 74 says the extension doesn't automatically access browsing data, but the content script inspects every page.
- **Proposed Solution:**
  - Move the counters to local storage, with a migration.
  - Reword the policy precisely.
  - Add a local log of recent errors, with a "Copy diagnostics" button in options for bug reports.
- **Impact:** Medium
- **Acceptance criteria:**
  - The migration is tested.
  - The policy, the website (`web/privacy.html`) and the store listing all agree.
- **Estimate:** S

### 16. `[Feature]: Generic thread model; Reddit and GitHub issue/PR extractors`

- **Labels:** `enhancement` (suggested: `area:integration`, `phase:3`). 👤 Confirm the priority list.
- **Feature Category:** New Integration (website/platform support)
- **Problem or Use Case:**
  - Hacker News threads use a one-off renderer whose quote markers appear to pile up with depth (`hackernews.js:209-222`), and a regex converter (`utils.js:232`).
  - Reddit and GitHub threads are major sources for LLM use and aren't supported.
- **Proposed Solution:**
  - A thread model (author, time, score, body, replies) with one compact renderer; bodies go through the v2 engine.
  - Hacker News moves to it.
  - New Reddit (new and old UI) and GitHub (issues, PRs, discussions) adapters.
  - Follow the AGENTS.md website update steps for the new integrations.
- **Impact:** High
- **Acceptance criteria:**
  - Each site has expected-output fixtures.
  - Reply depth grows by one marker per level.
  - Integration toggles exist for the new sites.
- **Estimate:** L

### 17. `[Feature]: Send-to webhook redo (service-worker-only secrets, optional host permissions)`

- **Labels:** `enhancement` (suggested: `area:security`, `phase:4`). 👤 Needs your answer to question 5.
- **Feature Category:** New Integration (website/platform support)
- **Problem or Use Case:** The API work on `release/1.3` was reverted from `main` in `344c8f5` because it landed on the wrong branch. That implementation:
  - is wired into every extractor
  - reads secrets in the content script (`content/handlers/apiHandler.js`)
  - has a background handler that fetches whatever request it's sent (`background.js:55-90`)
  - contradicts the privacy policy's "never sent to external servers"
- **Proposed Solution:**
  - Add a `webhook:<profileId>` target to `deliver()`.
  - The content script sends only the profile ID and the variables. The service worker loads the secrets from local storage, fills in the template, and makes the request.
  - Ask for permission to reach the endpoint's site when the profile is saved.
  - Show a payload preview and a "Send test" button.
  - Put the Notion and other examples in docs, not code.
- **Alternatives Considered:** Rebase `release/1.3` as it is.
- **Impact:** Medium
- **Acceptance criteria:**
  - No secret is ever present in the content script (checked by a test).
  - Requests only go to sites the user granted permission for.
  - The policy and store disclosures are updated.
- **Estimate:** L
- **Depends on:** issues 6 and 14.

### 18. `[Feature]: Type-check JS with JSDoc + tsc --noEmit; CI hardening`

- **Labels:** `enhancement` (suggested: `area:dx`, `phase:1`, `agent-ready`)
- **Feature Category:** Developer Experience
- **Problem or Use Case:**
  - There is no type checking, and setting keys and message shapes are plain strings across 40+ storage reads.
  - CI runs the tests twice and has no lint or format checks.
  - The build edits the tracked `manifest.json` (`scripts/prepare-manifest.js`).
  - `pnpm install` creates an untracked `pnpm-workspace.yaml`.
- **Proposed Solution:**
  - Add a `jsconfig.json` with `checkJs` over `shared/` and `core/`, plus `@types/chrome`, with a settings type derived from `DEFAULTS`.
  - CI steps: lint, format check, type check, one test run with coverage, then the benchmark.
  - Generate the manifest into `extension/dist/` (or a staging folder for packaging).
  - Pin the esbuild build setting in the pnpm config.
- **Impact:** Medium
- **Acceptance criteria:**
  - CI is green with every step.
  - A build leaves `git status` clean.
- **Estimate:** M

### 19. `[Feature]: Cleanup: dead code, dead setting, duplicated popup/options modules, doc references`

- **Labels:** `enhancement` (suggested: `phase:0`, `agent-ready`)
- **Feature Category:** Developer Experience
- **Problem or Use Case:**
  - The `setButton*` helpers in `utils.js:254-290` are unused outside tests.
  - The "preserve code blocks" setting (`options.html:562`, `universal.js:120`) has no effect.
  - `popup/{domainIgnore,importExport,accordion}.js` duplicate the `options/` versions.
  - `AGENTS.md` points to the missing `docs/refactoring-plan.md` and `docs/testing-overview.md`.
  - `defaults.js:44` still uses `chat.openai.com`.
- **Proposed Solution:**
  - Delete the dead code.
  - Remove the setting and clean it out of storage.
  - Move the shared modules to `shared/ui/`.
  - Write short `docs/architecture.md` and `docs/testing.md` files and fix the references.
  - Update the default chat URL.
- **Impact:** Low (nice to have)
- **Acceptance criteria:**
  - `pnpm lint` and the tests pass.
  - Nothing refers to removed files.
- **Estimate:** S

---

### 20. `[Feature]: Automate Chrome Web Store publishing from CI`

- **Labels:** `enhancement` (suggested: `area:dx`, `phase:0`)
- **Feature Category:** Developer Experience (testing, build, docs)
- **Problem or Use Case:** Releasing means running `pnpm run package` locally and uploading the zip in the Chrome Web Store dashboard by hand.
- **Proposed Solution:**
  - On a `v*` tag, a GitHub Action runs `pnpm run package`, attaches the zip to a GitHub Release, and uploads and submits it for review through the Chrome Web Store API (for example with the `chrome-webstore-upload-cli` package).
  - Credentials (extension ID, OAuth client ID/secret, refresh token) live in GitHub Actions secrets; the owner creates them once in Google Cloud.
  - Optionally publish to a trusted-testers track first.
- **Impact:** Medium
- **Acceptance criteria:**
  - Pushing a version tag produces a GitHub Release with the zip and a new draft or submitted item in the Web Store.
  - A dry-run mode exists for testing the workflow.
  - Setup steps are documented in `CONTRIBUTING.md` or `docs/`.
- **Estimate:** S–M

### 21. `[Feature]: Remove the Hacker News front-page integration (keep item pages only)`

- **Labels:** `enhancement` (suggested: `phase:0`, `agent-ready`)
- **Feature Category:** New Integration (website/platform support)
- **Problem or Use Case:** The HN integration has two modes: item/comment pages and list pages (front page, `/newest`, `/ask`, …). Only the item mode is used; the list mode adds code (`isHNNewsPage` in `content.js`, the news path in `hackernews.js`), seven `hnNews*` settings, a KPI type and UI.
- **Proposed Solution:** Remove list-page extraction, its settings, options UI and KPI; HN list pages show no button (or fall back to universal; owner's call, default: no button). Clean the removed keys from storage.
- **Impact:** Low
- **Acceptance criteria:**
  - Item pages work unchanged.
  - No `hnNews*` settings remain in code, UI or `DEFAULTS`.
  - Changelog notes the removal.
- **Estimate:** S

### 22. `[Feature]: User-defined / pluggable extractors (future)`

- **Labels:** `enhancement` (suggested: `area:architecture`, `future`)
- **Feature Category:** New Integration (website/platform support)
- **Problem or Use Case:** Adding a site means a code change and a release. Users can't add their own site rules.
- **Proposed Solution:** After the pipeline (issue 6) and per-site cleanup rules exist, let users add declarative site rules (URL match, root selector, remove list, header fields) in options, with import/export. No user-supplied JavaScript (MV3 forbids remote code).
- **Impact:** Medium
- **Acceptance criteria:** A user can add a rule for a new site in options and get cleaner output there without a release.
- **Estimate:** M–L
- **Depends on:** issue 6 and the per-site cleanup rules.

---

## Open questions for you

1. **How should the extension get page access?** Is a floating button on every page core to the product?
   - If yes, choose Option A: a small loader, still with access to all sites.
   - If the popup, shortcuts and context menu are enough, choose Option B: `activeTab` only. Users see a much friendlier install warning, and the privacy story is better.
2. **Who is the main user?** Someone pasting into ChatGPT or Claude (prioritise tokens, metadata, selection and preview), or someone saving to notes (prioritise frontmatter, files and webhooks)? This decides the order of Phases 3 and 4.
3. **What should the default header be?** Keep today's `# Title / **URL:**`, or switch the default to YAML frontmatter or `<document>` tags? Would changing the default count as a breaking change for a 2.0?
4. **Do you want history?** You removed the last-extraction banner in 1.2.0 as noise. Do you want an opt-in local history with re-copy, or none?
5. **What happens to `release/1.3` and `feat/linkedin-jobs-integration`?**
   - My recommendation: freeze them and move the useful pieces into the new pipeline.
   - The alternative is to merge `release/1.3` into `main` first and refactor after, which means many more conflicts and more code to migrate.
   - Is the LinkedIn integration still wanted?
6. **Which integrations come next, in order?** Reddit, GitHub, Stack Overflow, docs sites, Wikipedia, PDFs, LinkedIn?
7. **Translations:** is there a non-English audience worth the cost? If so, which languages first?
8. **Token counts:** whose count should the UI show: an exact OpenAI count, or a model-neutral estimate? Is an "≈" in the button's notification acceptable?
9. **Browsers:** Chrome only, or also Firefox and Edge? Firefox handles some of the needed APIs differently, which affects Phase 2.
10. **Usage counters:** keep them (moved to local storage) or drop them? Either way, I recommend there's still no remote telemetry.
11. **Releases:** should CI upload to the Chrome Web Store (this needs store credentials stored as GitHub secrets), or should CI only build the zip and you keep uploading by hand?
