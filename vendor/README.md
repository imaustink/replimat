# Vendored code

Third-party files, checked in as-is so the build needs no network or package manager. `build.mjs`
inlines them into `dist/index.html`.

| File | What | Version | License |
| --- | --- | --- | --- |
| `three.min.js` | [Three.js](https://github.com/mrdoob/three.js), `build/three.min.js` | r128 | MIT |
| `OrbitControls.js` | Three.js `examples/js/controls/OrbitControls.js` (the non-module build) | r128 | MIT |
| `manifold.js` | [Manifold](https://github.com/elalish/manifold) (`manifold-3d` on npm), `manifold.js` | 3.5.4 | Apache-2.0 |
| `manifold.wasm` | the matching `manifold.wasm` | 3.5.4 | Apache-2.0 |
| `russo-one.json` | glyph outlines flattened from [Russo One](https://fonts.google.com/specimen/Russo+One) by Jovanny Lemonad (outlines only) | — | SIL OFL 1.1 |

Local changes:

- `manifold.js` has a header comment and ends with `self.__ManifoldModule=Module;`, so the plugin
  worker can find the factory after the file is loaded as a classic script. Keep that line when
  upgrading.
- `three.min.js` and `OrbitControls.js` have a one-line header comment.

`three.min.js`, `manifold.js` and `russo-one.json` are also fed to the plugin sandbox worker (see
`plugWorkerURL()` in `src/app/11-plugins.js`), which is why they are separate `<script>` elements
in `src/index.html`.

Three.js dropped the non-module builds (`three.min.js`, `examples/js`) in r160 and r148, so a big
upgrade also means loading Three as an ES module.
