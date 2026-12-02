export default {
  entry: "stub-entry.js",
  vite: {
    resolve: { conditions: ["custom-client"] },
    ssr: { resolve: { conditions: ["custom-ssr"] } },
  },
};
