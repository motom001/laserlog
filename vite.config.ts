/// <reference types="vitest/config" />
import { execSync } from 'node:child_process';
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

/** The commit this build comes from and its time, for "About laserlog" and the diagnostics report (src/app/build.ts). */
function gitBuild(): { commit: string; time: string } {
  try {
    const [commit, time] = execSync('git log -1 --format=%H%n%cI', { encoding: 'utf8' }).trim().split('\n');
    return { commit: commit ?? '', time: time ?? '' };
  } catch {
    return { commit: process.env.GITHUB_SHA ?? '', time: '' };
  }
}

// Relative base so the build works on GitHub Pages under a sub-path, on its own domain and anywhere else.
export default defineConfig({
  base: './',
  plugins: [versionFile()],
  define: { __BUILD__: JSON.stringify(gitBuild()) },
  build: { target: 'es2022' },
  test: { include: ['tests/**/*.test.ts'] },
});
