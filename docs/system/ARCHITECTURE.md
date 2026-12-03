# Architecture

`fetchmd` is a Node.js CLI that converts HTML into clean markdown through a linear pipeline:

1. Parse input modes (`url`, `--file`, or `stdin`) and flags (`--raw`, `--stats`, `--json`)
2. For each input, resolve and load HTML (inputs are processed with bounded concurrency; output stays in input order)
3. Extract primary article content (or skip with `--raw`)
4. Convert HTML to markdown; compute stats only for `--stats` or `--json`
5. Output: plain markdown to stdout, or structured JSON (`--json`)
6. Optionally write stats to stderr (`--stats`)

## Runtime Shape

- Language/runtime: TypeScript on Node.js (ESM)
- CLI parser: Commander
- Extraction: Mozilla Readability + JSDOM
- Rendering: Puppeteer (optional, for `--render` mode)
- Conversion: Turndown + `turndown-plugin-gfm`
- Tests: Vitest (unit + e2e)

## Module Map

- `src/index.ts`: process entrypoint, EPIPE handling, top-level error handling
- `src/pipeline.ts`: orchestrates parse -> input(s) -> extract -> convert -> output (plain or JSON)
- `src/pool.ts`: bounded-concurrency, order-preserving async map used to process multiple inputs in parallel
- `src/cli.ts`: argument parsing, multi-input collection, and flag handling
- `src/input.ts`: URL/file/stdin input resolution with 5MB limit
- `src/security.ts`: URL protocol + DNS/IP SSRF validation
- `src/fetch.ts`: HTTPS fetch with timeout, size limit, manual redirects, and charset-aware decoding
- `src/extract.ts`: Readability extraction with body fallback
- `src/convert.ts`: HTML-to-markdown transformation and post-processing
- `src/render.ts`: headless browser rendering with Puppeteer (optional dependency)
- `src/stats.ts`: word count, token estimation, and output size formatting

## Data Flow

- URL mode (standard):
  - `validateUrl()` enforces HTTPS and blocks private/internal hosts
  - `fetchHtml()` fetches with timeout and max size
  - Redirect locations are re-validated on each hop
- URL mode (`--render`):
  - `validateUrl()` checks the initial URL
  - `renderHtml()` launches a headless browser page, navigates, waits for `networkidle2`
  - Browser handles redirects internally (not individually validated)
  - Rendered HTML is extracted via `page.content()`
- File/stdin mode:
  - HTML is read directly with size checks
- Extraction:
  - Readability extracts article content
  - If Readability fails, full `<body>` HTML is used as fallback
- Conversion:
  - Turndown converts to markdown
  - Post-processing trims trailing spaces, collapses blank lines, and ensures one trailing newline

## Error and Exit Behavior

- Success: markdown to stdout, exit code `0`
- Failure: error to stderr, exit code `1`
- Partial failure (multi-input): successful results still output, failed inputs logged to stderr, exit code `1`
- Broken pipe (`EPIPE`): exits `0` to support Unix pipelines like `| head`

## Security Boundaries

- Allowed protocols: HTTPS only
- Blocked hostname: `localhost`
- Blocked IP ranges include loopback, private RFC1918, link-local, and IPv6 local ranges (the unspecified address `::`, loopback `::1`, unique-local `fc00::/7`, and link-local `fe80::/10`, matched numerically so compressed and expanded forms agree). IPv4-mapped IPv6 literals (e.g. `[::ffff:169.254.169.254]`, including the hex-compressed form) are decoded to their embedded IPv4 and re-checked against the private-IPv4 rules
- DNS resolution is validated before fetch (note: re-resolution at connect time means DNS-rebinding TOCTOU is not fully mitigated — see `docs/project/BACKLOG.md`)
- Response/input limits reduce resource-exhaustion risk
