# Security

**Continuum runs entirely on your machine.** Your code and the records it keeps never leave it: there is no account, no cloud and no telemetry. The only network request it makes is a once-a-day check of the npm registry for a newer version, which sends npm the package name and your IP address, as `npx` does, and which you can turn off with `continuum config update-check off`.

## What is masked before anything is stored

Everything Continuum records from a repository passes through redaction first, on every capture path: hooks, the MCP server, the CLI and the dashboard.

- **Built-in rules** mask common token formats and long random-looking strings.
- **Your own patterns** (`redactPatterns` in `.continuum/config.json`, or the dashboard's Settings page) sit on top. The dashboard shows what a pattern would mask in a sample, and refuses one that will not compile or could hang on catastrophic backtracking.
- **`.continuumignore`** lists paths, in gitignore syntax, that are never hashed, recorded, diffed or put in a briefing.
- **What you type to agents** is not recorded unless you turn it on (`continuum config prompts on`); then it is redacted and pasted blocks are dropped.
- If the config or `.continuumignore` cannot be read, Continuum records nothing until it is fixed.

## The local dashboard

`continuum serve` listens only on `127.0.0.1`. It prints a one-time link with an access token, which becomes an `HttpOnly`, `SameSite=Strict` cookie and is stripped from the address bar. Every write needs a per-run CSRF token, and requests from any origin but the dashboard's own are refused, which blocks DNS rebinding and cross-site reads.

## Deleting your data

`continuum forget` removes records by path, session or date and rewrites the database so they are gone, not just hidden. `continuum export` writes everything to a file you can read, and `continuum uninstall --purge` removes Continuum and its data from a repository.

## How releases are built

- GitHub Actions are pinned to commit SHAs, and Dependabot proposes updates weekly.
- Releases are published to npm through trusted publishing: the workflow signs in with a short-lived OIDC token, and no npm token is stored anywhere.
- The package is one bundled file, shipped with the licenses of the packages it bundles.

## This website

The site sets no cookies, runs no analytics and loads nothing from other origins. It is served with a strict Content-Security-Policy (`default-src 'self'`), `X-Frame-Options: DENY` and `nosniff`.

## Reporting a vulnerability

Please report it privately through [GitHub's private vulnerability reporting](https://github.com/PranavOaR/continuum-plugin/security/advisories/new) on Continuum's public plugin repository, never in a public issue. Include the Continuum version (`npx getcontinuum --version`), what an attacker needs, and steps to reproduce. The same contact is in [`/.well-known/security.txt`](/.well-known/security.txt).
