# mpa

## 1.0.1

### Patch Changes

- 95489ea: Include Svelte and Node conditions when resolving client and SSR exports.
- 64c88a6: Link Svelte component CSS emitted by `svelte.emitCss` in rendered views.
- c5fa152: Preserve additional Svelte Vite plugin options in Stack54 configuration.
- b36d434: Keep SSR JavaScript chunks in the server output while copying emitted assets to the client output.
- 2f0cb78: Remove components barrel export to avoid breaking import conditions resolution
- e3f9e24: Run integration transform hooks for configured views in dev mode.

## 1.0.0

### Major Changes

- 20eb193: Migrate Stack54 to Svelte 5. This is a breaking compatibility change: the new Stack54 major requires Svelte 5, and island components no longer support slotted children.

### Patch Changes

- b5156a6: Keep private environment replacements in Vite's SSR environment during development so client modules cannot receive private values.
- 8741960: Use Svelte's modern AST for compiler transforms and traverse it with `estree-walker`.
- 83373f0: Fix core asset handling
- d8ff7f5: Apply Svelte transforms to every configured Svelte file extension.

## 0.15.0

### Minor Changes

- da0c5d9: Adds support for emitting server generated assets
- ec35489: Skip remote assets in views to speed up build

### Patch Changes

- 3cf196b: Restart server when config files changes and adds restart key bindings
- bb862c6: Reduce filesystem operations to improve build time

## 0.14.0

### Minor Changes

- d70d118: Add support for environment specific configuration for server and client builds

### Patch Changes

- a4fefaf: Add support for copying static directory into build directory
- 018de08: Allow dynamic config by exporting a function that returns the config

## 0.13.0

### Minor Changes

- f88f97e: Resolve object-based entry configurations by globbing each entry value
- 76df603: Expand entry file type to match vite type and delegate resolving to real file to integrations that need to the entry file.

## 0.12.0

### Minor Changes

- 71369bd: Add service worker module to enable generated assets caching
- 4fad286: Produce build manifest, makes service worker caching possible

## 0.11.3

### Patch Changes

- c5dfb91: Use entry filename in config as is as output filename

## 0.11.2

### Patch Changes

- e1eb5ea: Fix issue where integrations get unprocessed svelte files due to user defined vite plugins getting processed before internal plugins

## 0.11.1

### Patch Changes

- 59b03ab: Provide components as standalone exports to avoid runtime/rendering issues due to platform specific APIs used by some components

## 0.11.0

### Minor Changes

- f3e4231: Add support for custom config file in CLI options

## 0.10.3

### Patch Changes

- 2ba2ea2: Add style tags to bundled assets and fix issue with missing asset in final output if multiple tags reference the same file

## 0.10.2

### Patch Changes

- 89f0397: Add generated version file to distro bundle

## 0.10.1

### Patch Changes

- d465c67: Preserve asset order as defined in source code

## 0.10.0

### Minor Changes

- 4139610: Handoff env handling to vite
- 040ee92: Adds CLI shortcuts to the development server

## 0.9.2

### Patch Changes

- ee62590: Uses consistent naming convention for exported APIs
- 9a73fa2: Adds types for the user and resolved config parameters passed to integration hooks

## 0.9.1

### Patch Changes

- f44ba52: Output final package version

## 0.9.0

### Minor Changes

- d945998: Refactors from effect to effection, in addition with proper error reporting to the console

## 0.8.1

### Patch Changes

- af66f61: Fixes views build failure caused by when no view found in project directory

## 0.8.0

### Minor Changes

- 2152754: Rename HotReload component to LiveReload to properly communicate its purpose, because it actually reloads the page instead of hot module replacement
- 3c97e59: Keep transform hook for only html files. Use vite transform hook for svelte files
- 4a07e92: Use original file extension instead of hardcoded .svelte to support user custom extension i.e markdown (.svex)

### Patch Changes

- f0a541e: Preprocess views before passing on to integrations to improve performance during build

## 0.7.0

### Minor Changes

- cfcb1bc: Remove hook to configure preview server. You should just run the build command and run your application server

### Patch Changes

- 5fcf548: Adds ClientOnly component that only renders its child on client browser
- 2289c26: Switch off emitting css by the vite svelte plugin dev to avoid issues with internal preprocessors getting css content in place of actual component markup
- acb1100: This change speeds up build by skipping views with no client assets and avoids module preload script injected by vite

## 0.6.0

### Minor Changes

- 1bf90c1: Add support for resolving view from multiple locations

### Patch Changes

- 06c05c6: Avoid ending streaming with error if Await promise rejects or errors
- a13d2ea: Make view config entries array only
- 5efe148: Provide environment variables in dev mode
- 8070de9: Only move generated assets if folder exists

## 0.5.2

### Patch Changes

- 4d359ac: Fix package exports

## 0.5.1

### Patch Changes

- c75ad78: Fix core package exports

## 0.5.1

### Patch Changes

- 590a1b1: Remove the wrapping html tag injected during build

## 0.5.0

### Minor Changes

- d2c2888: Export props serialization utils

## 0.4.0

### Minor Changes

- 3ca19cf: Export handler to convert hono instance to a node request handler, which enabled integrating a Hono app with something like express.js

### Patch Changes

- 3e561fb: Include link tag in asset realignment after secondary build

## 0.3.1

### Patch Changes

- fe552e9: Fix invalid html error by vite during build

## 0.3.0

### Minor Changes

- 121e285: Properly support script tags of type module in leaf components

### Patch Changes

- 34b90b9: Add helper to construct locals svelte context
- d2d0b1c: Rename props passing getter and setter functions

## 0.2.0

### Minor Changes

- fdedcab: Add hot reload feature

### Patch Changes

- be749d5: Correctly resolve and load vite virtual modules
- b9c83dd: Set secondary build as production build

## 0.1.0

### Minor Changes

- 20edbce: Add view rendering middleware with views autosuggestion

### Patch Changes

- 9819365: Properly resolve package json file

## 0.0.3

### Patch Changes

- 721358d: Change package name

## 0.0.2

### Patch Changes

- a6bfe4f: Fix release pipeline

## 0.0.1

### Patch Changes

- 90e2eb5: Initial release
