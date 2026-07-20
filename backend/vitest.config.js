module.exports = {
  test: {
    globals: true,
    environment: "node",
    setupFiles: ["./tests/setupEnv.js"],
    testTimeout: 120_000,
    hookTimeout: 120_000,
    fileParallelism: false,
  },
};
