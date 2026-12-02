const path = require("path");
const HtmlWebpackPlugin = require("html-webpack-plugin");
const MiniCssExtractPlugin = require("mini-css-extract-plugin");

module.exports = {
  mode: process.env.NODE_ENV === "production" ? "production" : "development",
  target: "web",
  entry: "./src/renderer.tsx",
  output: {
    filename: "renderer.js",
    path: path.resolve(__dirname, "../dist/renderer"),
    clean: true,
  },
  resolve: {
    extensions: [".ts", ".tsx", ".js"],
    alias: {
      "@": path.resolve(__dirname, "../src"),
    },
  },
  module: {
    rules: [
      {
        test: /\.tsx?$/,
        use: "ts-loader",
        exclude: /node_modules/,
      },
      {
        test: /\.css$/,
        include: [
          path.resolve(__dirname, "../src/styles"),
          path.resolve(__dirname, "../node_modules/@fontsource-variable"),
        ],
        use: [MiniCssExtractPlugin.loader, "css-loader", "postcss-loader"],
      },
      {
        test: /\.(woff2?|ttf|otf)$/,
        type: "asset/resource",
      },
    ],
  },
  plugins: [
    new HtmlWebpackPlugin({ template: "./public/index.html" }),
    new MiniCssExtractPlugin({ filename: "output.css" }),
  ],
  devServer: {
    static: path.resolve(__dirname, "../dist/renderer"),
    hot: true,
    port: 3000,
  },
};
