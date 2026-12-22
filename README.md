# vuln-yarn-berry

A small Yarn 4 (Berry) monorepo with **known vulnerable dependencies, on purpose**. It exists to test
dependency audit and remediation tools on a realistic Yarn workspace. Do not deploy it and do not copy
its dependency versions.

## Layout

| Directory | What it is |
| --- | --- |
| `packages/api` | A small HTTP API on Node's `http` module, with a WebSocket endpoint and a JSON5 config file |
| `packages/web` | A build-time renderer that turns a JSON5 site description into static HTML pages |
| `packages/shared` | A library both use (cookie reading, URL slugs) |

The root is a private workspace root. Yarn comes from Corepack (`packageManager` pins 4.19.0) and Node.js
from `.nvmrc` (the 24 line, the same in `engines.node`).

Yarn settings (`.yarnrc.yml`): the `node-modules` linker, a minimum release age of three days, and one
package scope served from `registry.yarnpkg.com`. The root `package.json` has a `resolutions` entry that
pins one transitive package, and one member uses a dependency patched with `yarn patch`; the patch is in
`.yarn/patches/`. There are no zero-installs: no cache, no `.pnp.cjs` and no Yarn release are committed.

## Planted cases

Each case is a different package with a published GitHub security advisory, and each needs a different
kind of fix:

| Case | Where | Fix it needs |
| --- | --- | --- |
| Direct, production | a dependency of `api`, pinned below its fixed release | raise the declared version (same major) |
| Direct, development | a development dependency of `web`, pinned below its fixed release | raise the declared version (same major) |
| Through a parent | a package below a dependency of `shared`, which `api` and `web` reach through the workspace; the parent pins it exactly | upgrade the parent to a later release of the same major |
| No parent fix | a package below a dependency of `api`; no release of that parent accepts a fixed version | a `resolutions` override |
| Locked older | a package below a dependency of `api` whose declared range already accepts the fixed release; the lockfile keeps an older one, set with `yarn set resolution` | refresh the lockfile entry |
| No fixed release | a dependency of `web` that nothing uses, with no fixed release | remove it |
| Declared twice | the same package and range declared by both `api` and `web` | raise both declarations together |

The application code itself is ordinary and is not the subject of the sample.

## Run it

```sh
corepack enable
YARN_ENABLE_SCRIPTS=0 yarn install --immutable
yarn test
```

`yarn test` runs every member's `node --test` suite. The tests need no network after the install, and they
call each dependency the way the application does, so an upgrade that breaks the application fails a test.

## Licence

MIT. See [LICENSE](LICENSE).
