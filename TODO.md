# TODO

Actionable work items. The `README.md` files describe what the project **is**
and where it's **going**; this file tracks what still has to be **done**. Keep
them separate — a readme that accumulates task lists goes stale silently, and a
reader can no longer tell current state from wishful thinking.

Roadmap-level direction lives in the root [Readme](README.md#roadmap).
Architectural decisions and their rationale live in [ADR.md](ADR.md). Items here
should be concrete enough to close.

---

## Before a Marketplace release

- [ ] **Create the `leplusorg` publisher** on the Visual Studio Code Marketplace
      _and_ on [Open VSX](https://open-vsx.org). Both are required by
      `release.yml`; Open VSX is what serves VSCodium, Gitpod and Cursor users.
- [ ] **Add the repository secrets** `VSCE_PAT`, `OVSX_PAT` and `NPM_TOKEN`.
      Without them `release.yml` fails at the publish step, after having already
      built and tagged.
- [ ] **Pin `ovsx` in the publish path.** `release.yml` still runs
      `npx --yes ovsx`, which resolves whatever is latest on npm _at publish
      time_ and executes it with `OVSX_PAT` in the environment. Unlike `vsce`,
      `ovsx` is declared in no `package.json`, so it is outside the lockfile and
      invisible to Dependabot — which is why it could not be fixed in the same
      pass. Add it as a devDependency of `packages/core`, then invoke it as
      `pnpm --filter catchme exec ovsx publish "$PWD/catchme.vsix" …` to match
      what the Marketplace step now does. The `$PWD` matters: `pnpm exec` runs
      from `packages/core`, but the artifact is written to the repository root,
      so a bare `catchme.vsix` fails with `ENOENT`. See ADR-0018.
- [ ] **Re-run the extension-host tests** (`pnpm --filter catchme run
test:integration`). They last passed before the call-chain work landed.
      Risk is low — they assert on the API surface, not tree contents, which the
      47 smoke checks cover — but the gap is real.

## Dependency hygiene

- [ ] **Keep `@types/vscode` pinned to `engines.vscode`.** Both are `1.105.0`
      as of 2026-09-06 and must move together: `vsce package` hard-fails when
      the types exceed the engine floor, and types _below_ it would under-report
      what the oldest supported editor offers. `dependabot.yml` ignores the
      package for this reason, so floor bumps are manual and deliberate. The
      _newest_ published version is pinned separately in
      `tools/vscode-types-latest/package.json` and is Dependabot-managed. Both
      are compiled by `pnpm test` and both block. When a Dependabot pull request
      on that manifest goes red, the fix belongs here — record the breakage and
      adapt the source, rather than raising the floor or skipping past the bad
      version. `pnpm run typecheck:vscode-api` runs the same check on its own.
      See ADR-0019 and `tools/vscode-types-latest/README.md`.

      The Dependabot ignore is the only guard. Bulk upgrade tools such as
      npm-check-updates never read `dependabot.yml`, so they raise the floor pin
      with everything else: one run on 2026-12-28 moved it to `1.150.0` in all
      five packages. After such a run, put `@types/vscode` back before
      committing; `pnpm test` fails until you do. If it keeps happening, add
      `reject: ["@types/vscode"]` to a repo-root `.ncurc` file, which
      npm-check-updates picks up automatically (confirmed on 2026-12-28).

- [ ] **Keep `@types/node` on the extension host's Node major.** Visual Studio Code 1.105,
      the `engines.vscode` floor, runs extensions on Node 22, so the types are
      pinned to `22.x` as of 2026-12-30. Types for a newer Node would let the
      code call APIs that the oldest supported editor does not have. CI runs on
      Node 24 because the dev tooling needs it (`@vscode/test-electron` 4
      requires 24.5), which is why `engines.node` and `node-version` are not the
      reference here. `dependabot.yml` ignores major updates for this reason;
      raise the major by hand when the `engines.vscode` floor moves to an editor
      on a newer Node. The same npm-check-updates caveat as `@types/vscode`
      applies.

- [ ] **Require the CI check in branch protection.** The `@types/vscode`
      canary above only works if a red pull request actually stops:
      `automerge.yml` calls `gh pr merge --auto`, which waits for _required_
      status checks and merges immediately when none are configured. Until the
      `Node (build, lint, unit tests)` check is required on `main`, a breaking
      upstream bump would merge itself and the warning would be lost.
- [ ] **Drop the CVE-2026-78254 suppression when the Java floor rises.**
      `server-java/dependency-check-suppressions.xml` suppresses the Ant
      1.10.17 path traversal because the fix (Ant 1.10.18) only ships in
      jdt.ls 1.62.0+ and the Eclipse 2026-12 train, which all require Java 25,
      while the runtime floor stays at Java 21 (ADR-0014). Ant is compile-time
      only and is not in the shipped jar. When the floor moves to 25, bump both
      p2 pins and delete the entry. Its `until` date (2027-06-30) makes the scan
      fail again if this is forgotten.
- [ ] **Move the Maven wrapper to 3.10 once Tycho supports it.** Maven 3.10.0
      replaces Resolver 1.9 with Resolver 2, whose request validator rejects
      classifiers containing `/`, `\`, `..` or `:`. Tycho 5.0.4 (the latest as
      of 2026-10-07) exposes jars nested inside bundles as dependencies
      classified by their in-bundle path — `org.apache.ant`'s `lib/ant.jar`
      and friends — so the build fails with `Invalid Collect Request` before
      any mojo runs. The wrapper stays on 3.9.16 and `dependabot.yml` ignores
      `org.apache.maven:apache-maven >= 3.10.0`. When a Tycho release fixes
      it, bump Tycho, then the wrapper (`distributionUrl` _and_
      `distributionSha256Sum`), and drop the ignore.

## Coverage gaps

- [ ] **Interprocedural Java fixtures beyond the happy path.** `Propagation.java`
      covers a two-hop escape into a handler. Nothing yet exercises multi-catch,
      try-with-resources, or a `finally` _across_ method boundaries — only
      within one method (`BasicHandlers.java`).
- [ ] **A non-Java fixture.** `fixtures/` has one language. The generic provider
      is covered by unit tests but never by an end-to-end fixture run, so the
      conformance kit has never been exercised against a second language.
- [ ] **Wire the conformance kit into CI.** `runConformance` is implemented and
      unit-tested, but no CI job actually runs it over `fixtures/` with a live
      provider.

## Known limitations worth revisiting

- [ ] **The engine's `visited` set is global, not per-path.** When two chains
      converge on the same call site only the first continues, so results are
      _representative_ routes rather than exhaustive ones. Deliberate (it bounds
      cyclic and diamond-shaped graphs), but if users report missing paths this
      is the cause. See ADR-0010 and the comment in
      `packages/core/src/engine/interproceduralEngine.ts`.
- [ ] **Generic provider is brace-only.** Python's indent-based `try`/`except`
      needs a separate scanner; the language list deliberately excludes it
      rather than claiming broken support.
- [ ] **jdt.ls is pinned to a dated snapshot repository**
      (`1.60.0.202606262232`). Bump deliberately — Dependabot cannot see p2
      repositories, so this will never be flagged automatically.

## Housekeeping

- [ ] **Narrow the super-linter prose rules.** The `ci(super-linter): linting`
      pass rewrote link text (`[README]` → `[Readme]`), expanded "Visual Studio Code" to
      "Visual Studio Code" inside product names, and broke a continuation indent
      in this file. Prose rules that rewrite proper nouns and link text cost
      more than they return.
- [ ] **Prune `packages/core/.vscode-test/`** occasionally. `vscode-test`
      downloads whatever Visual Studio Code version is current, so builds
      accumulate — currently 2.7 GB across three (1.135.0, 1.136.0, 1.136.1).
      Gitignored, local only. Pinning a version would stop the growth but would
      also have hidden the 1.110+ binary-rename break, so leaving it unpinned is
      the deliberate choice.
- [ ] **Type the test fakes instead of asserting them.** Biome's
      `noUnsafeTypeAssertion` is on for `src/` but off for test files, which
      hand partial fakes to the code under test with `as` (37 occurrences
      across the five `*.test.ts` files, as of 2026-12-30). Move them onto one
      typed helper per package (for example `fake<T>(parts: Partial<T>): T`),
      so the cast lives in a single place with a suppression comment. Then
      drop `noUnsafeTypeAssertion` from the test override in `.biome.json`.
- [ ] **Turn on ECJ's annotation-based null analysis.** `server-java/pom.xml`
      enables ECJ's flow-based `null` warnings, but not `nullAnnot`, which also
      checks method contracts. It needs `org.eclipse.jdt.annotation` as a bundle
      dependency and `@NonNullByDefault` on the package. The JDT DOM API is not
      annotated, so expect external annotations or casts where AST nodes come
      back nullable.
- [ ] **Use unnamed catch parameters once Java 22 is the floor.**
      `ExceptionFlowAnalyzer.findCallers` ignores its `OperationCanceledException`
      and `CatchMeDelegateCommandHandler.isThrowable` its `JavaModelException`,
      and Java 21 (`java.minVersion`) has no `_` for that. Both methods carry a
      method-wide `@SuppressWarnings("unused")` for ECJ's
      `unusedExceptionParam`. Replace them with `catch (… _)` when
      `java.minVersion` reaches 22.

## Standing rules

Not closeable, but easy to forget:

- **Commit `pnpm-lock.yaml` whenever dependencies change.** CI uses
  `--frozen-lockfile` and will fail on drift.
- **Run `pnpm run typecheck` before pushing.** `pnpm run build` bundles
  `packages/core` with esbuild, which strips types without checking them, so the
  build alone cannot catch a type error there. `typecheck` also checks the plain
  JavaScript (`tsconfig.js.json`). The unit tests, which vitest runs without
  checking types, are checked by `pnpm run lint` (`tsconfig.test.json` in each
  package).
