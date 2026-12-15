import GithubSlugger, { slug as githubSlug } from "github-slugger";
import type { Element as HastElement } from "hast";
import type { FilePath, FullSlug } from "@quartz-community/types";

export type { FilePath, FullSlug };

/** No '/index' ending, no file extension, can have trailing slash for folders. */
export type SimpleSlug = string & { _brand: "SimpleSlug" };

/** Starts with './' or '../', used for navigation. */
export type RelativeURL = string & { _brand: "RelativeURL" };

export interface TransformOptions {
  strategy: "absolute" | "relative" | "shortest";
  allSlugs: FullSlug[];
}

export function isFilePath(s: string): s is FilePath {
  const validStart = !s.startsWith(".");
  return validStart && _hasFileExtension(s);
}

export function isFullSlug(s: string): s is FullSlug {
  const validStart = !(s.startsWith(".") || s.startsWith("/"));
  const validEnding = !s.endsWith("/");
  return validStart && validEnding && !_containsForbiddenCharacters(s);
}

export function isSimpleSlug(s: string): s is SimpleSlug {
  const validStart = !(s.startsWith(".") || (s.length > 1 && s.startsWith("/")));
  const validEnding = !endsWith(s, "index");
  return validStart && !_containsForbiddenCharacters(s) && validEnding && !_hasFileExtension(s);
}

export function isRelativeURL(s: string): s is RelativeURL {
  const validStart = /^\.{1,2}/.test(s);
  const validEnding = !endsWith(s, "index");
  return validStart && validEnding && ![".md", ".html"].includes(getFileExtension(s) ?? "");
}

export function isAbsoluteURL(s: string): boolean {
  try {
    new URL(s);
  } catch {
    return false;
  }
  return true;
}

export function simplifySlug(fp: FullSlug | string): SimpleSlug {
  const res = stripSlashes(trimSuffix(fp, "index"), true);
  return (res.length === 0 ? "/" : res) as SimpleSlug;
}

export function getFullSlug(window: Window): FullSlug {
  const res = window.document.body.dataset.slug! as FullSlug;
  return res;
}

export function getFullSlugFromUrl(): FullSlug {
  let rawSlug = decodeURI(window.location.pathname);
  if (rawSlug.endsWith("/")) rawSlug = rawSlug.slice(0, -1);
  if (rawSlug.startsWith("/")) rawSlug = rawSlug.slice(1);
  return rawSlug as FullSlug;
}

export function slugifyFilePath(fp: FilePath, excludeExt?: boolean): FullSlug {
  fp = stripSlashes(fp) as FilePath;
  const ext = getFileExtension(fp);
  const withoutFileExt = ext ? fp.slice(0, -ext.length) : fp;
  const finalExt = excludeExt || [".md", ".html", undefined].includes(ext) ? "" : ext;

  let slug = _sluggify(withoutFileExt);

  if (endsWith(slug, "_index")) {
    slug = slug.replace(/_index$/, "index");
  }

  // Obsidian "Folder Notes" convention (insideFolder storage): a file named the
  // same as its parent folder is treated as the folder's landing page. Rewrite
  // `folder/folder` → `folder/index` so every downstream consumer (trie, link
  // resolver, simplifySlug, isFolderPath) sees the canonical Quartz slug shape
  // and Just Works. A top-level single-segment slug is NOT rewritten — that
  // represents Obsidian's `parentFolder` storage mode, which Quartz already
  // routes as a regular top-level page.
  const segments = slug.split("/");
  if (segments.length >= 2 && segments[segments.length - 1] === segments[segments.length - 2]) {
    segments[segments.length - 1] = "index";
    slug = segments.join("/");
  }

  return (slug + (finalExt ?? "")) as FullSlug;
}

export function joinSegments(...args: string[]): string {
  if (args.length === 0) {
    return "";
  }

  let joined = args
    .filter((segment) => segment !== "" && segment !== "/")
    .map((segment) => stripSlashes(segment))
    .join("/");

  const first = args[0];
  const last = args[args.length - 1];

  if (first?.startsWith("/")) {
    joined = "/" + joined;
  }

  if (last?.endsWith("/")) {
    joined = joined + "/";
  }

  return joined;
}

export function resolvePath(to: string): string {
  if (to.startsWith("/")) return to;
  return "/" + to;
}

/** Read the base path injected at build time via `data-basepath` on `<body>`.
 *  Returns `""` for root deployments, e.g. `"/repository"` for subdirectory. */
export function getBasePath(): string {
  if (typeof document === "undefined") return "";
  return document.body?.dataset?.basepath ?? "";
}

/** Resolve a slug to an absolute URL path, prepending the site's base path.
 *  e.g. `resolveBasePath("features/Callouts")` → `"/repository/features/Callouts"` */
export function resolveBasePath(to: string, basePath?: string): string {
  const base = basePath ?? getBasePath();
  const slug = to.startsWith("/") ? to : "/" + to;
  return base + slug;
}

export function endsWith(s: string, suffix: string): boolean {
  return s === suffix || s.endsWith("/" + suffix);
}

export function trimSuffix(s: string, suffix: string): string {
  if (endsWith(s, suffix)) {
    s = s.slice(0, -suffix.length);
  }
  return s;
}

export function stripSlashes(s: string, onlyStripPrefix?: boolean): string {
  if (s.startsWith("/")) {
    s = s.substring(1);
  }

  if (!onlyStripPrefix && s.endsWith("/")) {
    s = s.slice(0, -1);
  }

  return s;
}

export function getFileExtension(s: string): string | undefined {
  return s.match(/\.[A-Za-z0-9]+$/)?.[0];
}

export function isFolderPath(fplike: string): boolean {
  return (
    fplike.endsWith("/") ||
    endsWith(fplike, "index") ||
    endsWith(fplike, "index.md") ||
    endsWith(fplike, "index.html")
  );
}

export function getAllSegmentPrefixes(path: string): string[] {
  const segments = path.split("/");
  const results: string[] = [];
  for (let i = 0; i < segments.length; i++) {
    results.push(segments.slice(0, i + 1).join("/"));
  }
  return results;
}

export function pathToRoot(slug: FullSlug): RelativeURL {
  let rootPath = slug
    .split("/")
    .filter((x) => x !== "")
    .slice(0, -1)
    .map((_) => "..")
    .join("/");

  if (rootPath.length === 0) {
    rootPath = ".";
  }

  return rootPath as RelativeURL;
}

export function resolveRelative(current: FullSlug, target: FullSlug | SimpleSlug): RelativeURL {
  const res = joinSegments(pathToRoot(current), simplifySlug(target as FullSlug)) as RelativeURL;
  return res;
}

/**
 * The slug of a heading's text: the `id` Quartz gives a heading, and the
 * anchor every link or table-of-contents entry to that heading must use.
 *
 * Same rule as GitHub and `rehype-slug` (`github-slugger`): lowercase,
 * punctuation removed, each space replaced by `-`. Non-Latin letters and
 * digits are kept, e.g. `"监听 127.0.0.1（推荐）"` → `"监听-127001推荐"`.
 *
 * Use {@link HeadingSlugger} when slugging every heading on a page, so that
 * repeated headings get unique ids (`foo`, `foo-1`, …).
 */
export function slugHeading(text: string): string {
  return githubSlug(text);
}

/**
 * Slugs the headings of one page in document order with {@link slugHeading},
 * numbering repeats the way GitHub and `rehype-slug` do (`foo`, `foo-1`,
 * `foo-2`). Create one per page, or call `reset()` between pages.
 */
export class HeadingSlugger {
  private readonly slugger = new GithubSlugger();

  /** Slug `text`, unique among the slugs this instance has returned. */
  slug(text: string): string {
    return this.slugger.slug(text);
  }

  reset(): void {
    this.slugger.reset();
  }
}

/**
 * The anchor Obsidian writes when it links to a heading with this text.
 *
 * Obsidian anchors cannot hold `:`, `|`, `^`, `#` or `\`, so Obsidian replaces
 * each with a space and collapses the spaces: `"Colon:unspaced"` →
 * `"Colon unspaced"`. Slugging this with {@link slugHeading} gives the anchor
 * a link written in Obsidian resolves to; when it differs from the heading's
 * `id`, heading producers can add it as an alias id.
 */
export function obsidianHeadingAnchor(text: string): string {
  return text
    .replace(/[:|^#\\]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Point a same-page anchor link (`href` starting with `#`, as written) at an
 * `id` on the page. `ids` holds every `id` on the page.
 *
 * - An anchor that already names an id (as written or percent-decoded) is
 *   returned unchanged.
 * - `#^name` (an Obsidian block reference) is a block's anchor, never a
 *   heading's: it points at the block's id `^name` (lowercased, see
 *   {@link blockAnchor}), as in Obsidian, where blocks and headings are
 *   separate namespaces.
 * - Otherwise, when the anchor is a heading's text, it points at the
 *   heading's id: the anchor slugged with {@link slugHeading}, e.g.
 *   `#监听 127.0.0.1（推荐）` → `#监听-127001推荐`.
 * - An anchor that names no id either way is returned unchanged, so a link to
 *   an id added later (raw HTML, another plugin) keeps working.
 */
export function resolveAnchorHref(href: string, ids: ReadonlySet<string>): string {
  if (!href.startsWith("#") || href.length === 1) return href;
  const raw = href.slice(1);
  let decoded = raw;
  try {
    decoded = decodeURIComponent(raw);
  } catch {
    // keep the anchor as written
  }
  if (ids.has(raw) || ids.has(decoded)) return href;
  if (decoded.startsWith("^")) return blockAnchor(decoded.slice(1));
  const slugged = slugHeading(decoded);
  return ids.has(slugged) ? "#" + slugged : href;
}

/**
 * The anchor of the block `^name`: `#^name`, lowercased. Blocks get the id `^name`
 * (rehype-obsidian), so a block's anchor never equals a heading's, whose slugs have no `^`: block
 * `^para-1` and heading `## Para 1` are `#^para-1` and `#para-1`, as in Obsidian.
 */
export function blockAnchor(name: string): string {
  return "#^" + name.toLowerCase();
}

/**
 * Split a link into its path and its anchor. A heading anchor is slugged with
 * {@link slugHeading} (`#My Heading` → `#my-heading`); a block reference keeps its `^`
 * (`#^MyBlock` → `#^myblock`, see {@link blockAnchor}). PDF anchors pass through.
 */
export function splitAnchor(link: string): [string, string] {
  const [fp, anchor] = link.split("#", 2);
  if (fp!.endsWith(".pdf")) {
    return [fp!, anchor === undefined ? "" : `#${anchor}`];
  }
  if (anchor === undefined) {
    return [fp!, ""];
  }
  if (anchor.startsWith("^")) return [fp!, blockAnchor(anchor.slice(1))];
  return [fp!, "#" + slugHeading(anchor)];
}

export function slugTag(tag: string): string {
  return tag
    .split("/")
    .map((tagSegment) => _sluggify(tagSegment))
    .join("/");
}

/** `decodeURI`, or the input unchanged when it is not valid percent-encoding (`%zz`, `a%E2.md`). */
function _safeDecodeURI(s: string): string {
  try {
    return decodeURI(s);
  } catch {
    return s;
  }
}

/**
 * Whether a link's path (before any `#`) percent-decodes. Obsidian treats a Markdown link whose
 * path does not (`[x](%zz)`, `[x](a%E2.md)`) as external.
 */
export function linkPathDecodes(link: string): boolean {
  const hash = link.indexOf("#");
  try {
    decodeURI(hash === -1 ? link : link.slice(0, hash));
    return true;
  } catch {
    return false;
  }
}

export function transformInternalLink(link: string): RelativeURL {
  const [fplike, anchor] = splitAnchor(_safeDecodeURI(link));

  const segments = fplike.split("/").filter((x) => x.length > 0);
  const prefix = segments.filter(_isRelativeSegment).join("/");
  const fp = segments.filter((seg) => !_isRelativeSegment(seg) && seg !== "").join("/");

  const slugged = slugifyFilePath(fp as FilePath);
  const simpleSlug = simplifySlug(slugged);
  const folderPath = isFolderPath(fplike) || isFolderPath(slugged);
  const joined = joinSegments(stripSlashes(prefix), stripSlashes(simpleSlug));
  const trail = folderPath ? "/" : "";
  const res = (_addRelativeToStart(joined) + trail + anchor) as RelativeURL;
  return res;
}

interface SlugIndex {
  /** The array as it was indexed: plugins add slugs to `allSlugs` in place while parsing. */
  snapshot: readonly FullSlug[];
  all: Set<FullSlug>;
  /** The slugs by their last segment (`a/b/name` under `name`). */
  byName: Map<string, FullSlug[]>;
  /** The folder notes (`…/name/index`) by their folder's name. */
  folderNotes: Map<string, FullSlug[]>;
}

const slugIndexes = new WeakMap<readonly FullSlug[], SlugIndex>();

const sameSlugs = (a: readonly FullSlug[], b: readonly FullSlug[]) =>
  a.length === b.length && a.every((slug, i) => slug === b[i]);

/**
 * Lookups over `allSlugs`, built once per array (and again when its contents change), so a link
 * no longer scans and splits every slug of the site.
 * @internal
 */
function slugIndex(allSlugs: readonly FullSlug[]): SlugIndex {
  const cached = slugIndexes.get(allSlugs);
  if (cached && sameSlugs(cached.snapshot, allSlugs)) return cached;
  const byName = new Map<string, FullSlug[]>();
  const folderNotes = new Map<string, FullSlug[]>();
  const add = (map: Map<string, FullSlug[]>, key: string, slug: FullSlug) => {
    const list = map.get(key);
    if (list) list.push(slug);
    else map.set(key, [slug]);
  };
  for (const slug of allSlugs) {
    const parts = slug.split("/");
    add(byName, parts.at(-1)!, slug);
    if (parts.at(-1) === "index" && parts.length > 1) add(folderNotes, parts.at(-2)!, slug);
  }
  const index = { snapshot: [...allSlugs], all: new Set(allSlugs), byName, folderNotes };
  slugIndexes.set(allSlugs, index);
  return index;
}

export function transformLink(src: FullSlug, target: string, opts: TransformOptions): RelativeURL {
  const targetSlug = transformInternalLink(target);
  const decoded = _safeDecodeURI(target);
  const slugs = slugIndex(opts.allSlugs);

  // When src is a folder page (e.g. "Compendium/Spells" backed by index.md),
  // the browser serves it at "/Compendium/Spells/" with a trailing slash.
  // pathToRoot needs the "/index" suffix to compute the correct depth.
  const effectiveSrc =
    !endsWith(src, "index") && slugs.all.has(`${src}/index` as FullSlug)
      ? (`${src}/index` as FullSlug)
      : src;

  // A target that climbs out of the page's folder (`../../tags/foo`, as plugins build links with
  // `pathToRoot`) is relative to the page under every strategy: it cannot name a path from the
  // vault root. Reading it as one dropped only its first `.`, and with `pathToRoot` in front
  // the link climbed one folder too many, which leaves a site served under a base path.
  // A target written with `./` is relative to the page too, as in Obsidian: `[[./index]]` in
  // `folder/special` is `folder/index`, not the home page.
  if (opts.strategy === "relative" || targetSlug.startsWith("../") || decoded.startsWith("./")) {
    const relative = _resolveRelativeFolderNote(src, target) ?? (targetSlug as RelativeURL);
    if (opts.strategy !== "shortest") return relative;
    // Obsidian resolves a relative target that names no page as the path it leads to, from
    // the folder the `../`s climbed to: `../beta/current` in `folder/special` is
    // `beta/current` from the root, a partial path.
    const { path: joinedPath, folder: base } = _joinRelative(effectiveSrc, targetSlug);
    const [joinedSlug, anchor] = splitAnchor(joinedPath);
    const isFolderTarget = isFolderPath(targetSlug);
    const joined = stripSlashes(joinedSlug);
    const named = (slug: string) =>
      slugs.all.has(slug as FullSlug) || slugs.all.has(joinSegments(slug, "index") as FullSlug);
    if (named(joined)) return relative;
    const match = _shortestMatch(base, joined, isFolderTarget, slugs);
    return match ? ((resolveRelative(effectiveSrc, match) + anchor) as RelativeURL) : relative;
  }

  const folderTail = isFolderPath(targetSlug) ? "/" : "";
  const canonicalSlug = stripSlashes(targetSlug.slice(".".length));
  const [targetCanonical, targetAnchor] = splitAnchor(canonicalSlug);

  // A target starting with `/` is a path from the vault root, which Obsidian doesn't match by
  // name: `[[/current]]` without a root `current.md` links nowhere.
  if (opts.strategy === "shortest" && !decoded.startsWith("/")) {
    const match = _shortestMatch(
      effectiveSrc.split("/").slice(0, -1).join("/"),
      targetCanonical,
      isFolderPath(targetSlug),
      slugs,
    );
    if (match) return (resolveRelative(effectiveSrc, match) + targetAnchor) as RelativeURL;
  }

  return (joinSegments(pathToRoot(effectiveSrc), canonicalSlug) + folderTail) as RelativeURL;
}

/**
 * The page a `shortest` link names, as Obsidian resolves it (MetadataCache.getLinkpathDest):
 * the page at that path from the root; else the pages whose path ends with it (a name, or a
 * partial path such as `beta/current`), those under `folder` (the linking page's folder,
 * subfolders included) first, each group shortest path first. Obsidian keeps pages of equal
 * length in the order it indexed them, which is nearly alphabetical but varies between
 * launches; here they are alphabetical. `undefined` when no page matches.
 * @internal
 */
function _shortestMatch(
  folder: string,
  target: string,
  isFolderTarget: boolean,
  { byName, folderNotes }: SlugIndex,
): FullSlug | undefined {
  const isMultiSegment = target.includes("/");
  // Only slugs whose last segment can match are tested (the tests below are unchanged): the
  // target's last segment, and for a folder target also the folder notes (`…/index`).
  const name = target.slice(target.lastIndexOf("/") + 1);
  const candidates = !isMultiSegment
    ? (byName.get(target) ?? [])
    : isFolderTarget && name !== "index"
      ? [...(byName.get(name) ?? []), ...(byName.get("index") ?? [])]
      : (byName.get(name) ?? []);
  let matches = candidates.filter((slug) => {
    if (isMultiSegment) {
      // Multi-segment partial path: match by suffix
      if (slug === target || slug.endsWith("/" + target)) {
        return true;
      }
      // Folder targets have "/index" stripped — also match the "/index" variant
      if (isFolderTarget) {
        const withIndex = target + "/index";
        return slug === withIndex || slug.endsWith("/" + withIndex);
      }
      return false;
    }
    return slug.split("/").at(-1) === target;
  });

  // Folder note Foo/Foo.md slugs to Foo/index, so its last segment never matches [[Foo]]
  // Retry by folder name, only when no real file claims it
  if (matches.length === 0 && !isMultiSegment) {
    matches = (folderNotes.get(target) ?? []).filter((slug) => {
      const parts = slug.split("/");
      return parts.at(-1) === "index" && parts.at(-2) === target;
    });
  }

  if (matches.length <= 1) return matches[0];
  if (matches.includes(target as FullSlug)) return target as FullSlug;
  const byLength = (a: string, b: string) => a.length - b.length || (a < b ? -1 : a > b ? 1 : 0);
  const under = (slug: string) => folder === "" || slug.startsWith(folder + "/");
  return [
    ...matches.filter(under).sort(byLength),
    ...matches.filter((slug) => !under(slug)).sort(byLength),
  ][0];
}

/**
 * The slug a relative link (`./x`, `../x`) leads to from `src`, with its anchor, never above
 * the root (as a browser resolves `../` there), and the folder its leading `../`s climb to.
 * @internal
 */
function _joinRelative(src: FullSlug, link: string): { path: string; folder: string } {
  const [path, anchor] = splitAnchor(link);
  const segments = src.split("/").slice(0, -1);
  const parts = path.split("/").filter((part) => part !== "." && part !== "");
  while (parts[0] === "..") {
    parts.shift();
    segments.pop();
  }
  const folder = segments.join("/");
  for (const part of parts) {
    if (part === "..") segments.pop();
    else segments.push(part);
  }
  return { path: segments.join("/") + anchor, folder };
}

/**
 * A relative link can name a folder note (`topic/Topic.md`, slugged
 * `topic/index`) without spelling out its folder, e.g. `./Topic.md` written
 * inside `topic/`. `slugifyFilePath` only sees the segments the link spells
 * out, so apply the folder-note rule to the target as resolved against the
 * source's folder, and return the link with its file name replaced by
 * `index`. Returns `undefined` when the target is not such a folder note.
 * @internal
 */
function _resolveRelativeFolderNote(src: FullSlug, target: string): RelativeURL | undefined {
  let decoded: string;
  try {
    decoded = decodeURI(target);
  } catch {
    return undefined;
  }
  const hashIdx = decoded.indexOf("#");
  const fplike = hashIdx === -1 ? decoded : decoded.slice(0, hashIdx);
  const rest = hashIdx === -1 ? "" : decoded.slice(hashIdx);
  if (fplike === "" || fplike.endsWith("/") || fplike.startsWith("/")) return undefined;

  const ext = getFileExtension(fplike);
  if (![".md", ".html", undefined].includes(ext)) return undefined;

  const segments = fplike.split("/");
  const fileName = segments[segments.length - 1]!;
  const fileSlug = slugifyPath(ext ? fileName.slice(0, -ext.length) : fileName);
  if (fileSlug === "index") return undefined;

  // Resolve the link's folder against the source's folder (both as slugs)
  const resolved = src.split("/").slice(0, -1);
  for (const seg of segments.slice(0, -1)) {
    if (seg === "" || seg === ".") continue;
    if (seg === "..") {
      if (resolved.length === 0) return undefined;
      resolved.pop();
    } else {
      resolved.push(slugifyPath(seg));
    }
  }

  if (resolved.length === 0 || resolved[resolved.length - 1] !== fileSlug) return undefined;

  segments[segments.length - 1] = "index" + (ext ?? "");
  return transformInternalLink(encodeURI(segments.join("/") + rest));
}

export interface SlugOptions {
  /**
   * Strip accents and other diacritics from slugs (`české/čeština` → `ceske/cestina`).
   * Quartz sets this from `configuration.slugs.stripDiacritics`. Default `false`.
   */
  stripDiacritics?: boolean;
}

// Kept on globalThis under a registered symbol, so every copy of this package loaded in the same
// thread (Quartz core and each plugin may resolve their own) sees the same setting.
const SLUG_OPTIONS = Symbol.for("@quartz-community/utils/slugOptions");
type SlugOptionsHost = { [SLUG_OPTIONS]?: SlugOptions };

/**
 * Set how paths and tags become slugs, for this thread (Quartz calls it when the config is
 * loaded, in the main thread and in every worker). `undefined` restores the defaults.
 */
export function setSlugOptions(options: SlugOptions | undefined): void {
  (globalThis as SlugOptionsHost)[SLUG_OPTIONS] = { ...(options ?? {}) };
}

export function getSlugOptions(): Readonly<SlugOptions> {
  return (globalThis as SlugOptionsHost)[SLUG_OPTIONS] ?? {};
}

/**
 * Latin letters without a decomposition, written as Latin letters without diacritics (the
 * usual ASCII spelling), so their slugs need no percent-encoding either.
 */
const LATIN_FOLDS: Record<string, string> = {
  ł: "l",
  Ł: "L",
  ø: "o",
  Ø: "O",
  đ: "d",
  Đ: "D",
  ð: "d",
  Ð: "D",
  ħ: "h",
  Ħ: "H",
  ŧ: "t",
  Ŧ: "T",
  ŀ: "l",
  Ŀ: "L",
  ı: "i",
  ƚ: "l",
  ƀ: "b",
  ɨ: "i",
  ʉ: "u",
  ß: "ss",
  ẞ: "SS",
  æ: "ae",
  Æ: "AE",
  œ: "oe",
  Œ: "OE",
  þ: "th",
  Þ: "Th",
};
const LATIN_FOLD_RE = new RegExp(`[${Object.keys(LATIN_FOLDS).join("")}]`, "gu");
// a Latin letter and the combining marks on it
const LATIN_WITH_MARKS_RE = /(\p{Script=Latin})\p{M}+/gu;

/**
 * Strip diacritics from Latin letters (`Čeština` → `Cestina`, `Łódź` → `Lodz`, `Straße` →
 * `Strasse`), so a slug in a Latin-script language needs no percent-encoding. Marks are removed
 * only from Latin letters, after canonical decomposition: other scripts keep theirs, since their
 * slugs are percent-encoded either way and their marks can be part of the letter (Russian `й`,
 * `ё`; Greek `ά`; Hangul, kana with dakuten, Devanagari, Hebrew and Arabic). The result is
 * recomposed (NFC).
 */
export function stripDiacritics(s: string): string {
  return s
    .normalize("NFD")
    .replace(LATIN_WITH_MARKS_RE, "$1")
    .replace(LATIN_FOLD_RE, (c) => LATIN_FOLDS[c] ?? c)
    .normalize("NFC");
}

/**
 * Slugify a file path for use as an href.
 * Replaces whitespace→hyphens, &→-and-, %→-percent, removes ? and #, and
 * lowercases the result so that link matching is case-insensitive (matching
 * Obsidian's link-resolution semantics). Operates per segment so directory
 * separators are preserved. With `setSlugOptions({ stripDiacritics: true })` diacritics are
 * stripped as well (this also applies to `slugifyFilePath`, `slugTag` and link resolution).
 */
export function slugifyPath(s: string): string {
  // NFC, as Obsidian resolves paths: `cafe\u0301.md` (NFD, as macOS spells it) and `café.md` are
  // the same note, so a file and a link spelled either way get the same slug
  const normalized = s.normalize("NFC");
  return (getSlugOptions().stripDiacritics ? stripDiacritics(normalized) : normalized)
    .split("/")
    .map((segment) =>
      segment
        .replace(/\s/g, "-")
        .replace(/&/g, "-and-")
        .replace(/%/g, "-percent")
        .replace(/\?/g, "")
        .replace(/#/g, "")
        .replace(/[<>:"|*]/g, "")
        .toLowerCase(),
    )
    .join("/")
    .replace(/\/$/, "");
}

/**
 * Re-base the relative `href` and `src` attributes of a HAST element so that
 * links inside content originally resolved relative to `newBase` remain valid
 * when the element is embedded at a page with slug `curBase`.
 *
 * Used for transclusions and cross-slug HAST embedding (Quartz core's
 * `renderPage` transclude expansion, canvas-page's embedded file-nodes, and
 * any plugin that takes `vfile.data.htmlAst` from one page and renders it
 * inside another). Absolute URLs pass through unchanged.
 *
 * The element (and its children) are deep-cloned via `structuredClone`, so
 * the original HAST tree is never mutated.
 */
export function normalizeHastElement<T extends HastElement>(
  rawEl: T,
  curBase: FullSlug,
  newBase: FullSlug,
): T {
  const el = structuredClone(rawEl);
  _rebaseHastElement(el, "src", curBase, newBase);
  _rebaseHastElement(el, "href", curBase, newBase);
  if (el.children) {
    el.children = el.children.map((child) =>
      child.type === "element"
        ? (normalizeHastElement(child as HastElement, curBase, newBase) as typeof child)
        : child,
    );
  }
  return el;
}

/** @internal */
function _rebaseHastElement(
  el: HastElement,
  attr: "href" | "src",
  curBase: FullSlug,
  newBase: FullSlug,
): void {
  const value = el.properties?.[attr];
  if (value === undefined || value === null) return;
  const href = String(value);
  if (!isRelativeURL(href)) return;
  // `href` is relative to the embedded page's directory. Take that directory
  // from the raw slug: `resolveRelative` simplifies its target, which strips a
  // trailing `index`, so for a folder note (`folder/index`) an extra `..`
  // would remove a real path segment.
  const targetDir = newBase.split("/").slice(0, -1).join("/");
  el.properties![attr] = joinSegments(pathToRoot(curBase), targetDir, href);
}

/** @internal */
function _sluggify(s: string): string {
  return slugifyPath(s);
}

function _containsForbiddenCharacters(s: string): boolean {
  return s.includes(" ") || s.includes("#") || s.includes("?") || s.includes("&");
}

function _hasFileExtension(s: string): boolean {
  return getFileExtension(s) !== undefined;
}

function _isRelativeSegment(s: string): boolean {
  return /^\.{0,2}$/.test(s);
}

function _addRelativeToStart(s: string): string {
  if (s === "") {
    s = ".";
  }

  if (!s.startsWith(".")) {
    s = joinSegments(".", s);
  }

  return s;
}
