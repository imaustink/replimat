# Replimat

Parametric 3D-printable parts in the browser: threaded fasteners, gears, project boxes and a
plugin system for everything else. Everything runs locally and exports as STL.

The app ships as **one self-contained HTML file**. It needs no server and no network, and its
Content-Security-Policy blocks all network access. The source is split into ordinary files, and a
small build script (Node, no dependencies) puts them back together.

## Develop

```sh
node build.mjs            # → dist/index.html
node build.mjs --watch    # rebuild on every change in src/ or vendor/
open dist/index.html      # works straight from disk; no dev server needed
```

Requires Node 18 or newer. The app and the build have no dependencies; `npm install` is only for
the tests.

## Test

```sh
npm install && npx playwright install chromium     # once

npm run test:quick     # everything except the exhaustive sweeps: the edit-and-check loop (~15 s)
npm test               # everything (~30 s); CI runs this
npm run test:unit      # geometry, build and plugin-source tests only, no browser (~5 s)
npm run test:failed    # only what failed last time
npm run test:changed   # only test files affected by uncommitted changes (needs git)
npm run test:ui        # Playwright's UI: pick, watch and step through tests
npm run test:update    # accept intended changes to the golden snapshots (review the diff!)
```

Each run rebuilds `dist/` first and tests that, in Chromium, the way users get it.

- `tests/unit/` runs in Node. `geo-core.js` runs in a `vm` context (`tests/helpers/geo.mjs`), and
  every built-in plugin and the starter template are type-checked against `replimat.d.ts`.
- `tests/e2e/` drives the real page. The `app` fixture in `tests/helpers/app.mjs` opens the app,
  fails the test on any console error (opt out with an `allow-errors` annotation), and has helpers
  for fields, pickers, plugins, downloads and dropped files. Use `app.settle()` after anything
  that rebuilds the model. It waits for the app to go idle; never add fixed sleeps.
- Every mesh checked must be closed and consistently wound (`tests/helpers/mesh.mjs`). Exports
  are compared with golden summaries in `tests/__snapshots__/`.
- Tests tagged `@sweep` try every option or parameter value. `test:quick` skips them.
- To keep the suite fast, tests switch off the app's draw loop (software WebGL is slow) and
  preview at draft quality. Exports are still full resolution. A test that needs the draw loop
  can use `test.use({ draw: true })`.

## Layout

```
src/
  index.html          markup; its <link>/<script src> tags are what build.mjs inlines
  styles.css
  geo-core.js         pure geometry (threads, solids, gears, STL); also runs in the plugin worker
  app/                the main app, one classic script split by area and joined in file-name order
    00-scene.js … 99-boot.js
  plugins/            built-in plugins, one real file each (01-spacer.js is also the starter template)
  plugin-api/         doc.js (starter template header) and replimat.d.ts (plugin typings)
vendor/               Three.js, Manifold (+ wasm) and font outlines; see vendor/README.md
build.mjs             the build
```

Things to know when editing:

- The files in `src/app/` are not modules. They are joined into one `<script>` and share top-level
  names, so order matters only for code that runs at load time (the boot code is last, in
  `99-boot.js`). To add a file, give it a number that sorts where it belongs.
- To add a built-in plugin, drop a `.js` file in `src/plugins/`. `embed('plugins/')` in
  `src/app/12-plugin-content.js` picks up every file there.
- Plugins run in a sandboxed Web Worker built from the `three-src`, `geo-core`, `font-data` and
  `mf-js` script elements. Keep those ids if you rearrange `src/index.html`.
- The page's CSP forbids every external resource. Anything new has to be inlined by the build
  (a `<script src>` / `<link rel="stylesheet">` under `src/`, or a `data:` URL).
- The build syntax-checks every inlined script, so a typo fails `node build.mjs` instead of
  showing up as a blank page.

## Deploy

`.github/workflows/ci.yml` runs the tests on every pull request and every push to `main`: the
unit tests in one job, and the browser tests split across three runners. npm packages and the
browser are cached, and a merged HTML report is uploaded as the `playwright-report` artifact.
When a push to `main` passes, the workflow builds `dist/` and publishes it to GitHub Pages at
https://replimat.kurpuis.com.

The domain is the `CNAME` file, which the deploy copies into the site. The repo's settings,
Pages included, and the domain's DNS record are managed with Terraform in
[imaustink/homelab](https://github.com/imaustink/homelab/blob/main/terraform/github/repos/replimat.yaml).
Change them there, not in the GitHub settings page.

User data (saved models, installed plugins, the work in progress) lives in the browser's
IndexedDB and localStorage for the page's origin. Moving the site to a different domain starts
users with an empty library; they can carry it over with Library → Export all / Import.
