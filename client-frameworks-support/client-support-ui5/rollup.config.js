import fs from 'node:fs';

const copyAssets = {
  name: 'copy-assets',
  buildEnd() {
    fs.mkdirSync('dist', { recursive: true });
    fs.copyFileSync('src/README.md', 'dist/README.md');
  }
};

export default {
  input: 'src/ui5-support-lib.js',
  output: {
    file: 'dist/ui5-support-lib.js',
    format: 'es',
    compact: true
  },
  plugins: [copyAssets]
};
