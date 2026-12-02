/// <reference types="vitest/config" />
import { createHash } from 'node:crypto';
import { defineConfig, type Plugin } from 'vite';

/**
 * Writes version.json next to the app, so open pages notice a new version
 * (src/app/update.ts, as in DomusVox). It lists the files of this build; their
 * names carry a hash of their content, so the list only changes when the app
 * itself changes, not when only the docs were built again.
 */
function versionFile(): Plugin {
  return {
    name: 'laserlog-version',
    apply: 'build',
    generateBundle(_options, bundle) {
      const files = Object.keys(bundle)
        .filter((name) => name.startsWith('assets/'))
        .sort();
      const build = createHash('sha256').update(files.join('\n')).digest('hex').slice(0, 12);
      this.emitFile({ type: 'asset', fileName: 'version.json', source: `${JSON.stringify({ build, files })}\n` });
    },
  };
}

// Relative base so the build works on GitHub Pages under a sub-path, on its own domain and anywhere else.
export default defineConfig({
  base: './',
  plugins: [versionFile()],
  build: { target: 'es2022' },
  test: { include: ['tests/**/*.test.ts'] },
});
