const path = require("path");

module.exports = {
  mode: process.env.NODE_ENV === "production" ? "production" : "development",
  target: "electron-main",
  entry: {
    bundle: "./src/main.ts",
    preload: "./src/preload.ts",
  },
  output: {
    filename: "[name].js",
    path: path.resolve(__dirname, "../dist/main"),
  },
  resolve: {
    extensions: [".ts", ".tsx", ".js"],
  },
  module: {
    rules: [
      {
        test: /\.tsx?$/,
        use: "ts-loader",
        exclude: /node_modules/,
      },
    ],
  },
};
