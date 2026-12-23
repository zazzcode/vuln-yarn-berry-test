# vuln-yarn-berry

A small Yarn 4 (Berry) monorepo. Do not deploy it and do not copy its dependency versions.

## Layout

| Directory | What it is |
| --- | --- |
| `packages/api` | A small HTTP API on Node's `http` module, with a WebSocket endpoint and a JSON5 config file |
| `packages/web` | A build-time renderer that turns a JSON5 site description into static HTML pages |
| `packages/shared` | A library both use (cookie reading, URL slugs) |

The root is a private workspace root. Yarn comes from Corepack (`packageManager` pins 4.19.0) and Node.js
from `.nvmrc` (the 24 line, the same in `engines.node`).

Yarn settings (`.yarnrc.yml`): the `node-modules` linker, a minimum release age of three days, and one
package scope served from `registry.yarnpkg.com`. The root `package.json` has a `resolutions` section
that pins two transitive packages, and one member uses a dependency patched with `yarn patch`; the patch is
in `.yarn/patches/`. There are no zero-installs: no cache, no `.pnp.cjs` and no Yarn release are committed.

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
