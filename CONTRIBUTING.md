# Contributing

Pull requests are welcome. Tick the "I agree" box in the pull request's description: a check fails until you do.

You keep the copyright in what you submit. By submitting a contribution, you:

- Grant SOLD MY STUFF HERE LLC d/b/a Piped Creations a perpetual, worldwide, irrevocable, non-exclusive, royalty-free, sublicensable and transferable license to use, copy, change, distribute, relicense and sell it, as part of this project or otherwise, including any patent rights you hold that it would infringe.
- Confirm that it's your own work, or that you have the right to submit it on these terms. If your employer has rights in what you make, you have its permission.
- Name anything in it that isn't yours (code, art, sounds, fonts), with where it's from and its license.

In plain terms:

- **It stays yours.** The license is non-exclusive: you may use your own contribution however you like, elsewhere too.
- **We may sell it.** Piped Creations may include your contribution in its paid products, such as Piped. The repository's license doesn't let anyone else sell the mod or anything made for it.
- **No warranty from you.** You give your contribution as is, without any warranty, unless you agree otherwise in writing.

A new dimension: change only its own folder in `plugin/dimensions/` (and its copy, below). See [plugin/dimensions/README.md](plugin/dimensions/README.md).

Any change in `plugin/`, a dimension's included: run `node tools/build-directory.mjs` and include `directory-plugin/`, the copy submitted to Anthropic's plugin directory. It is `plugin/` without what needs a shell; a check fails while it is out of date. Code only the full mod should have goes between `// @full` and `// @end` lines (see the script).

A change to the map or card drawing (`plugin/hooks/rts.ts`, `sheet.ts`, `stats.ts`, `rts-themes.ts`) or to `plugin/viewer/`: run `node tools/build-viewer.mjs` and include `plugin/viewer/engine.js`. It is what the window (`/portal window`) draws with, and a check fails while it is out of date.

These terms apply to contributions in place of the repository's license.
