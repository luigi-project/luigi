import svelte from 'rollup-plugin-svelte';
import commonjs from '@rollup/plugin-commonjs';
import resolve from '@rollup/plugin-node-resolve';
import terser from '@rollup/plugin-terser';
import autoPreprocess from 'svelte-preprocess';
import postcss from 'postcss';
import cssnano from 'cssnano';
import cssnanoLite from 'cssnano/presets/lite';
import * as sass from 'sass';
import * as csstree from 'css-tree';
import * as fs from 'fs';
import { fileURLToPath } from 'node:url';

const production = !process.env.ROLLUP_WATCH;

const THEMING_FONTS_BASE = 'node_modules/@sap-theming/theming-base-content/content/Base/baseLib';

// Minify a CSS string with cssnano's lite preset (production only). Lite runs
// only whitespace, comment, and empty-rule removal, so rules keep their source
// order.
const minifyCss = async (css) => {
  if (!production) return css;
  const result = await postcss([cssnano({ preset: cssnanoLite })]).process(css, { from: undefined });
  return result.css;
};

// Return a module's import graph ids in depth-first import order.
const getRecursiveImportOrder = (id, getModuleInfo, seen = new Set()) => {
  if (!id || seen.has(id)) return [];
  seen.add(id);
  const result = [id];
  const info = getModuleInfo(id);
  if (info) {
    for (const importFile of info.importedIds) {
      result.push(...getRecursiveImportOrder(importFile, getModuleInfo, seen));
    }
  }
  return result;
};

// Extract the virtual `<component>.css` modules from `svelte({ emitCss: true })`,
// concatenate in import order, minify, and emit one asset.
const extractSvelteCss = (fileName) => {
  const styles = new Map();
  return {
    name: 'extract-svelte-css',
    transform(code, id) {
      if (!id.endsWith('.css')) return null;
      styles.set(id, code);
      return { code: '', map: { mappings: '' } };
    },
    async generateBundle(_options, bundle) {
      if (styles.size === 0) return;
      const entryChunk = Object.values(bundle).find((c) => c.type === 'chunk' && c.isEntry);
      let ordered = [...styles.keys()];
      if (entryChunk && entryChunk.facadeModuleId) {
        const order = getRecursiveImportOrder(entryChunk.facadeModuleId, this.getModuleInfo);
        ordered = [...styles.keys()].sort((a, b) => order.indexOf(a) - order.indexOf(b));
      }
      const css = ordered.map((id) => styles.get(id)).join('\n');
      this.emitFile({ type: 'asset', fileName, source: await minifyCss(css) });
    }
  };
};

// Compile a single SCSS theme entrypoint, minify, and emit one CSS asset.
const compileScssTheme = ({ entry, fileName }) => ({
  name: `compile-scss-${fileName}`,
  async buildStart() {
    this.addWatchFile(entry);
  },
  async generateBundle() {
    const { css, loadedUrls } = sass.compile(entry, {
      loadPaths: ['node_modules'],
      silenceDeprecations: ['legacy-js-api', 'import']
    });
    for (const url of loadedUrls) {
      if (url.protocol === 'file:') this.addWatchFile(fileURLToPath(url));
    }
    this.emitFile({ type: 'asset', fileName, source: await minifyCss(css) });
  }
});

// No-op JS entry for the CSS-only theme bundles (rollup requires a JS input).
const VIRTUAL_CSS_ENTRY = 'luigi-virtual-css-entry';
const VIRTUAL_CSS_ENTRY_ID = '\0luigi-virtual-css-entry';
const virtualCssEntry = () => ({
  name: 'virtual-css-entry',
  resolveId(id) {
    return id === VIRTUAL_CSS_ENTRY ? VIRTUAL_CSS_ENTRY_ID : null;
  },
  load(id) {
    return id === VIRTUAL_CSS_ENTRY_ID ? 'export default {};' : null;
  }
});

const copyAssets = {
  name: 'copy-assets',
  buildEnd() {
    const themes = ['baseTheme', 'sap_horizon', 'sap_fiori_3'];
    for (const theme of themes) {
      const src = `${THEMING_FONTS_BASE}/${theme}/fonts`;
      if (fs.existsSync(src)) {
        fs.cpSync(src, `public/${theme}/fonts`, { recursive: true });
      }
    }
  }
};

// Removes the `--sapThemeMetaData-Base-baseLib:{...json...}` custom property
// declaration. Its value is a JSON object literal whose nested braces are not
// valid CSS custom-property syntax and break some downstream parsers. The
// value's outer `}` is terminated by either `;` (more declarations follow in
// the same `:root` block) or the block-closing `}` (declaration is last in its
// block). An inner JSON `}` is followed by neither, so the lazy match stops at
// the correct outer brace.
const SAP_THEME_METADATA_RE = /--sapThemeMetaData-Base-baseLib:\{[\s\S]*?\}(?:;|(?=\}))/;

// Suppress warnings
const onwarn = (warning, warn) => {
  // Suppress circular dependency warnings
  if (warning.code === 'CIRCULAR_DEPENDENCY') return;

  // Suppress Svelte unused CSS warnings
  if (warning.code === 'css-unused-selector' || warning.code === 'css_unused_selector') return;

  // Let everything else through
  warn(warning);
};

// Custom Luigi postprocessing plugin
const luigiPlugin = () => {
  return {
    name: 'luigi-postprocess',
    generateBundle(options, bundle) {
      const cssFile = bundle['luigi_core.css'];
      if (cssFile) {
        cssFile.source = cssFile.source.replace(/(\.svelte-[a-z0-9]+){2,}/g, match => {
          const singleHash = match.match(/\.svelte-[a-z0-9]+/g)[0];
          return singleHash;
        });
      }

      const jsFile = bundle['luigi.js'];
      if (jsFile) {
        // Replace dynamic import placeholder
        jsFile.code = jsFile.code.replace('__luigi_dyn_import_____________(', 'import(/* webpackIgnore: true */');

        // Remove ES module exports (not needed in IIFE)
        jsFile.code = jsFile.code.replace(/export\s*\{[^}]+\};?\s*$/m, '');

        // Wrap ES module output in IIFE (matching Vite's format)
        jsFile.code = '(function(){\n' + jsFile.code.replace('//# sourceMappingURL=luigi.js.map', '})();\n//# sourceMappingURL=luigi.js.map');

        // Update the sourcemap to account for the IIFE wrapper line
        const mapFile = bundle['luigi.js.map'];
        if (mapFile && mapFile.type === 'asset') {
          const mapContent = JSON.parse(mapFile.source);
          mapContent.mappings = ';' + mapContent.mappings;
          mapFile.source = JSON.stringify(mapContent);
        }
      }

      // Clean up temporary JS files created for CSS-only bundles
      if (bundle['fd_fiori_temp.js']) {
        delete bundle['fd_fiori_temp.js'];
      }
      if (bundle['fd_horizon_temp.js']) {
        delete bundle['fd_horizon_temp.js'];
      }
    },
    writeBundle() {
      // This runs after all files are written - combine CSS files
      if (fs.existsSync('./public/luigi_core.css') &&
          fs.existsSync('./public/fd_fiori.css') &&
          fs.existsSync('./public/fd_horizon.css')) {

        let coreCSS = fs.readFileSync('./public/luigi_core.css', 'utf8');
        let fioriCSS = fs.readFileSync('./public/fd_fiori.css', 'utf8');
        let horizonCSS = fs.readFileSync('./public/fd_horizon.css', 'utf8');

        // Deduplicate Svelte scoped class selectors (e.g., .svelte-abc.svelte-abc -> .svelte-abc)
        coreCSS = coreCSS.replace(/(\.svelte-[a-z0-9]+){2,}/g, match => {
          const singleHash = match.match(/\.svelte-[a-z0-9]+/g)[0];
          return singleHash;
        });

        // Fix font URLs - remove ../ since fonts are in public/ next to CSS
        fioriCSS = fioriCSS.replace(/url\(\.\.\/sap_fiori_3\//g, 'url(sap_fiori_3/');
        fioriCSS = fioriCSS.replace(/url\(\.\.\/baseTheme\//g, 'url(baseTheme/');
        horizonCSS = horizonCSS.replace(/url\(\.\.\/sap_horizon\//g, 'url(sap_horizon/');
        horizonCSS = horizonCSS.replace(/url\(\.\.\/baseTheme\//g, 'url(baseTheme/');

        // Strip --sapThemeMetaData-Base-baseLib custom property: its JSON value
        // is invalid CSS syntax and trips up some downstream tools. The
        // .sapThemeMetaData-Base-baseLib { background-image: url(data:...) }
        // selector is left untouched.
        fioriCSS = fioriCSS.replace(SAP_THEME_METADATA_RE, '');
        horizonCSS = horizonCSS.replace(SAP_THEME_METADATA_RE, '');

        // Sanity-check the strip: if the upstream CSS shape changes and the
        // regex stops matching, fail the build loudly instead of shipping a
        // broken bundle. We assert (a) the metadata declaration is gone and
        // (b) a known sibling variable in the same :root rule survived.
        for (const [name, css] of [['fiori', fioriCSS], ['horizon', horizonCSS]]) {
          if (css.includes('--sapThemeMetaData-Base-baseLib:')) {
            throw new Error(`[luigi-postprocess] ${name}: --sapThemeMetaData-Base-baseLib was not stripped. Upstream CSS shape may have changed; check SAP_THEME_METADATA_RE.`);
          }
          if (!css.includes('--sapBrandColor:')) {
            throw new Error(`[luigi-postprocess] ${name}: --sapBrandColor missing after strip. The regex likely ate too much; check SAP_THEME_METADATA_RE.`);
          }
        }

        const fullFioriCSS = coreCSS + '\n' + fioriCSS;
        const fullHorizonCSS = coreCSS + '\n' + horizonCSS;

        fs.writeFileSync('./public/luigi.css', fullFioriCSS);
        fs.writeFileSync('./public/luigi_horizon.css', fullHorizonCSS);

        // parse css and extract custom properties into dedicated file
        const cssVarArray = [];
        const ast = csstree.parse(fullFioriCSS);
        csstree.walk(ast, node => {
          if (node.type === 'Declaration' && node.property.startsWith('--')) {
            cssVarArray.push(node.property.substring(2));
          }
        });
        fs.writeFileSync('./public/luigi_theme_vars.js', 'window.__luigiThemeVars=' + JSON.stringify(cssVarArray) + ';');
      }

      // Clean up temp files from disk
      if (fs.existsSync('./public/fd_fiori_temp.js')) {
        fs.unlinkSync('./public/fd_fiori_temp.js');
      }
      if (fs.existsSync('./public/fd_horizon_temp.js')) {
        fs.unlinkSync('./public/fd_horizon_temp.js');
      }
    }
  };
};

export default [
  // Main bundle (JS + component CSS)
  {
    input: 'src/main.js',
    output: {
      sourcemap: true,
      file: 'public/luigi.js',
      format: 'es'
    },
    onwarn,
    plugins: [
      svelte({
        compilerOptions: {
          dev: !production
        },
        emitCss: true,
        onwarn: (warning, handler) => {
          if (warning.code === 'css-unused-selector' || warning.code === 'css_unused_selector') return;
          if (warning.code === 'element_invalid_self_closing_tag') return;
          handler(warning);
        },
        preprocess: autoPreprocess({
          sourceMap: !production,
          scss: {
            includePaths: ['src/styles'],
            prependData: `@import 'src/styles/_variables.scss';\n@import 'src/styles/_mixins.scss';`,
            silenceDeprecations: ['legacy-js-api', 'import']
          }
        })
      }),
      extractSvelteCss('luigi_core.css'),
      resolve({
        browser: true,
        dedupe: ['svelte']
      }),
      commonjs(),
      copyAssets,
      production && terser({
        mangle: {
          reserved: ['$']
        }
      }),
      luigiPlugin()
    ],
    watch: {
      clearScreen: false
    }
  },
  // Fiori theme SCSS
  {
    input: VIRTUAL_CSS_ENTRY,
    output: {
      file: 'public/fd_fiori_temp.js' // dummy output, we only care about CSS
    },
    onwarn,
    plugins: [
      virtualCssEntry(),
      compileScssTheme({ entry: 'src/styles/fd_fiori.scss', fileName: 'fd_fiori.css' }),
      luigiPlugin()
    ],
    watch: {
      clearScreen: false
    }
  },
  // Horizon theme SCSS
  {
    input: VIRTUAL_CSS_ENTRY,
    output: {
      file: 'public/fd_horizon_temp.js' // dummy output, we only care about CSS
    },
    onwarn,
    plugins: [
      virtualCssEntry(),
      compileScssTheme({ entry: 'src/styles/fd_horizon.scss', fileName: 'fd_horizon.css' }),
      // Apply custom postprocessing after all CSS is generated
      luigiPlugin()
    ],
    watch: {
      clearScreen: false
    }
  }
];
