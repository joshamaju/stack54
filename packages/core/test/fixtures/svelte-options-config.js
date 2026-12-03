export default {
  entry: "stub-entry.js",
  svelte: {
    include: ["src/components/**"],
    prebundleSvelteLibraries: true,
    onwarn: () => {},
  },
};
