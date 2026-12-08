const path = require('path');
const merge = require('lodash.merge');

const { readFileSync } = require('fs');

const babelSettings = JSON.parse(readFileSync('.babelrc'));

// The auth plugins are a small, stable set; list them explicitly rather than
// discovering them (previously via glob). Add a line here when adding a plugin.
const config = {
  entry: {
    'auth-oauth2': './auth/src/auth-oauth2/index.js',
    'auth-oidc': './auth/src/auth-oidc/index.js',
    'auth-oidc-pkce': './auth/src/auth-oidc-pkce/index.js'
  },
  output: {
    filename: './[name]/plugin.js',
    libraryExport: 'default',
    library: 'LuigiPlugin-[name]',
    libraryTarget: 'umd',
    path: path.join(path.resolve(__dirname), 'auth', 'public')
  },
  module: {
    rules: [
      {
        test: /\.js$/,
        exclude: /node_modules/,
        use: {
          loader: 'babel-loader',
          options: babelSettings
        }
      }
    ]
  },
  stats: {
    errorDetails: true
  }
};

// Extra per-plugin webpack config. Only auth-oidc needs one (it copies
// oidc-client.min.js into its output via copy-webpack-plugin).
merge(config, require('./auth/src/auth-oidc/webpack-extra.config.js'));

module.exports = config;
