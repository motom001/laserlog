// A new version, noticed while the page is open. Taken over from DomusVox
// (motom001/domusvox, packages/wall/src/components/UpdateNotice.tsx, #105):
// the build writes version.json with its file names, the page compares them
// with the files it runs on. The bar looks like Ablago's "new version" bar.

/** How often to look for a new version while the page stays open. */
export const CHECK_EVERY = 5 * 60 * 1000;

/** What the server says about the current build (version.json). */
export interface ServerBuild {
  readonly build: string;
  /** The files of that build, e.g. "assets/index-Ab12.js"; names change with their content. */
  readonly files?: readonly string[];
}

/** Reads version.json; undefined when it is not usable. */
export function parseBuild(data: unknown): ServerBuild | undefined {
  if (typeof data !== 'object' || data === null) return undefined;
  const { build, files } = data as { build?: unknown; files?: unknown };
  if (typeof build !== 'string') return undefined;
  if (!Array.isArray(files)) return { build };
  return { build, files: files.filter((f): f is string => typeof f === 'string') };
}

/** Asks the server which build is current, past every cache. Undefined if unknown. */
export async function currentBuild(): Promise<ServerBuild | undefined> {
  try {
    const response = await fetch(`version.json?t=${String(Date.now())}`, { cache: 'no-store' });
    if (!response.ok) return undefined;
    return parseBuild(await response.json());
  } catch {
    return undefined;
  }
}

/** The app files among these addresses: scripts and style sheets below assets/. */
export function ownFiles(urls: readonly string[], base: string): string[] {
  return urls
    .map((url) => /assets\/[^/?#]+$/.exec(new URL(url, base).pathname)?.[0])
    .filter((f): f is string => f !== undefined);
}

/** The app files this page runs on. */
export function pageFiles(doc: Document = document): string[] {
  return ownFiles(
    [
      ...[...doc.querySelectorAll<HTMLScriptElement>('script[src]')].map((s) => s.src),
      ...[...doc.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"][href]')].map((l) => l.href),
    ],
    doc.baseURI,
  );
}

/**
 * A new version is there only when a file this page runs on is no longer part
 * of the current build. A build of the docs alone changes nothing here.
 */
export function isNewer(server: ServerBuild, own: readonly string[]): boolean {
  if (!server.files || own.length === 0) return false;
  const current = new Set(server.files);
  return own.some((file) => !current.has(file));
}

/** The address to load again: one the page never had, so no cache can hand back the old page. */
export function freshUrl(href: string, build: string): string {
  const url = new URL(href);
  url.searchParams.set('v', build);
  return url.href;
}

/**
 * Looks for a new version when the page opens, every few minutes and when it
 * comes back into view; calls `found` once with the new build.
 */
export function watchForUpdates(found: (build: string) => void): void {
  const own = pageFiles();
  // Only built pages have hashed files to compare; the dev server has none.
  if (own.length === 0) return;
  let done = false;
  const check = async () => {
    if (done) return;
    const server = await currentBuild();
    if (!done && server && isNewer(server, own)) {
      done = true;
      found(server.build);
    }
  };
  void check();
  window.setInterval(() => void check(), CHECK_EVERY);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') void check();
  });
}
