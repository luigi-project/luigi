import resolve from '@rollup/plugin-node-resolve';
import babel from '@rollup/plugin-babel';
import json from '@rollup/plugin-json';
import terser from '@rollup/plugin-terser';
import fs from 'node:fs';
import path from 'node:path';

const copyAssets = {
  name: 'copy-assets',
  writeBundle() {
    const copyFile = (src, dest) => {
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      fs.copyFileSync(src, dest);
    };
    copyFile('./luigi-client.d.ts', './public/luigi-client.d.ts');
    copyFile('./luigi-client.d.ts', './public/esm/luigi-client.d.mts');
    copyFile('./luigi-element.d.ts', './public/luigi-element.d.ts');
    copyFile('src/luigi-element.js', 'public/luigi-element.js');
    fs.cpSync('public_root', 'public', { recursive: true });
  }
};

export default [{
  input: ['./src/luigi-client.js'],
  output: {
    dir: 'public',
    entryFileNames: 'luigi-client.js',
    format: 'umd',
    name: 'LuigiClient',
    esModule: false,
    sourcemap: true,
  },
  plugins: [
    resolve(),
    json(),
    terser(),
    babel({
      babelHelpers: 'bundled',
    }),
    copyAssets],
}, {
  input: ['./src/esm-exports.js'],
  output: {
    entryFileNames: 'luigi-client.mjs',
    format: 'esm',
    dir: './public/esm',
    exports: 'named',
    sourcemap: true,
  },
  plugins: [
    resolve(),
    json()
  ]
}];