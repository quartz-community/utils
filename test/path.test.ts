import { describe, it, expect, afterEach } from "vitest";
import {
  simplifySlug,
  joinSegments,
  resolvePath,
  resolveBasePath,
  endsWith,
  trimSuffix,
  stripSlashes,
  isFolderPath,
  getAllSegmentPrefixes,
  slugifyFilePath,
  slugifyPath,
  splitAnchor,
  slugHeading,
  HeadingSlugger,
  obsidianHeadingAnchor,
  resolveAnchorHref,
  transformInternalLink,
  linkPathDecodes,
  transformLink,
  normalizeHastElement,
  setSlugOptions,
  getSlugOptions,
  stripDiacritics,
  slugTag,
} from "../src/path.js";
import type { FilePath, FullSlug, TransformOptions } from "../src/path.js";
import type { Element as HastElement } from "hast";

describe("simplifySlug", () => {
  it("removes /index suffix", () => {
    expect(simplifySlug("folder/index")).toBe("folder/");
  });

  it("returns / for index only", () => {
    expect(simplifySlug("index")).toBe("/");
  });

  it("keeps non-index slugs unchanged", () => {
    expect(simplifySlug("page")).toBe("page");
  });
});

describe("joinSegments", () => {
  it("joins simple segments", () => {
    expect(joinSegments("a", "b", "c")).toBe("a/b/c");
  });

  it("handles leading slash", () => {
    expect(joinSegments("/a", "b")).toBe("/a/b");
  });

  it("handles trailing slash", () => {
    expect(joinSegments("a", "b/")).toBe("a/b/");
  });

  it("filters empty segments", () => {
    expect(joinSegments("a", "", "c")).toBe("a/c");
  });
});

describe("resolvePath", () => {
  it("adds leading slash if missing", () => {
    expect(resolvePath("blog/post")).toBe("/blog/post");
  });

  it("keeps existing leading slash", () => {
    expect(resolvePath("/already")).toBe("/already");
  });
});

describe("endsWith", () => {
  it("matches exact suffix", () => {
    expect(endsWith("folder/index", "index")).toBe(true);
  });

  it("matches exact string", () => {
    expect(endsWith("index", "index")).toBe(true);
  });

  it("does not match partial suffix", () => {
    expect(endsWith("myindex", "index")).toBe(false);
  });
});

describe("trimSuffix", () => {
  it("removes matching suffix", () => {
    expect(trimSuffix("folder/index", "index")).toBe("folder/");
  });

  it("keeps non-matching string", () => {
    expect(trimSuffix("page", "index")).toBe("page");
  });
});

describe("stripSlashes", () => {
  it("removes leading and trailing slashes", () => {
    expect(stripSlashes("/path/to/file/")).toBe("path/to/file");
  });

  it("removes only leading slash when specified", () => {
    expect(stripSlashes("/path/", true)).toBe("path/");
  });
});

describe("slugifyFilePath", () => {
  const slugify = (fp: string) => slugifyFilePath(fp as FilePath);

  describe("basic path handling", () => {
    it("strips .md extension from markdown files", () => {
      expect(slugify("content/post.md")).toBe("content/post");
    });

    it("strips .html extension", () => {
      expect(slugify("content/post.html")).toBe("content/post");
    });

    it("preserves non-markdown extensions", () => {
      expect(slugify("content/image.png")).toBe("content/image.png");
    });

    it("strips leading slash", () => {
      expect(slugify("/content/post.md")).toBe("content/post");
    });

    it("handles top-level index.md", () => {
      expect(slugify("index.md")).toBe("index");
    });

    it("handles nested index.md", () => {
      expect(slugify("content/index.md")).toBe("content/index");
    });
  });

  describe("Hugo _index convention", () => {
    it("rewrites trailing _index to index", () => {
      expect(slugify("content/_index.md")).toBe("content/index");
    });

    it("rewrites _index inside nested path", () => {
      expect(slugify("a/b/_index.md")).toBe("a/b/index");
    });
  });

  describe("Obsidian Folder Notes convention", () => {
    it("rewrites folder/folder.md to folder/index", () => {
      expect(slugify("characters/characters.md")).toBe("characters/index");
    });

    it("rewrites nested folder/folder.md to folder/index", () => {
      expect(slugify("fiction/books/books.md")).toBe("fiction/books/index");
    });

    it("rewrites deeply nested folder/folder.md", () => {
      expect(slugify("a/b/c/d/d.md")).toBe("a/b/c/d/index");
    });

    it("does NOT rewrite single-segment slugs (parentFolder storage is out of scope)", () => {
      expect(slugify("characters.md")).toBe("characters");
    });

    it("does NOT rewrite when last two segments differ", () => {
      expect(slugify("characters/alice.md")).toBe("characters/alice");
    });

    it("does NOT rewrite when basename matches a deeper ancestor but not direct parent", () => {
      expect(slugify("characters/sub/characters.md")).toBe("characters/sub/characters");
    });

    it("rewrites even when the inner folder is inside a same-named outer folder", () => {
      expect(slugify("a/a/a.md")).toBe("a/a/index");
    });

    it("leaves index.md as the canonical form unchanged", () => {
      expect(slugify("characters/index.md")).toBe("characters/index");
    });

    it("does not double-apply when folder literally named 'index' has index.md", () => {
      expect(slugify("index/index.md")).toBe("index/index");
    });

    it("handles nested folder literally named 'index'", () => {
      expect(slugify("docs/index/index.md")).toBe("docs/index/index");
    });

    it("rewrites slugified paths with special characters", () => {
      expect(slugify("my folder/my folder.md")).toBe("my-folder/index");
    });
  });

  describe("interaction with simplifySlug (end-to-end canonicalization)", () => {
    it("folder/folder.md routes to canonical folder URL via simplifySlug", () => {
      expect(simplifySlug(slugify("characters/characters.md"))).toBe("characters/");
    });

    it("folder/index.md and folder/folder.md produce identical simplified URLs", () => {
      expect(simplifySlug(slugify("characters/characters.md"))).toBe(
        simplifySlug(slugify("characters/index.md")),
      );
    });

    it("top-level index.md simplifies to root", () => {
      expect(simplifySlug(slugify("index.md"))).toBe("/");
    });
  });

  describe("interaction with isFolderPath", () => {
    it("classifies folder/folder.md output as a folder path", () => {
      expect(isFolderPath(slugify("characters/characters.md"))).toBe(true);
    });

    it("classifies regular file as non-folder", () => {
      expect(isFolderPath(slugify("characters/alice.md"))).toBe(false);
    });
  });
});

describe("isFolderPath", () => {
  it("detects trailing slash", () => {
    expect(isFolderPath("folder/")).toBe(true);
  });

  it("detects index suffix", () => {
    expect(isFolderPath("folder/index")).toBe(true);
  });

  it("returns false for files", () => {
    expect(isFolderPath("file.md")).toBe(false);
  });
});

describe("getAllSegmentPrefixes", () => {
  it("returns all prefixes", () => {
    expect(getAllSegmentPrefixes("a/b/c")).toEqual(["a", "a/b", "a/b/c"]);
  });
});

describe("resolveBasePath", () => {
  it("prepends explicit basePath to slug", () => {
    expect(resolveBasePath("features/Callouts", "/repository")).toBe(
      "/repository/features/Callouts",
    );
  });

  it("prepends explicit basePath to slug with leading slash", () => {
    expect(resolveBasePath("/features/Callouts", "/repository")).toBe(
      "/repository/features/Callouts",
    );
  });

  it("returns just /slug when basePath is empty (root deployment)", () => {
    expect(resolveBasePath("features/Callouts", "")).toBe("/features/Callouts");
  });

  it("handles empty slug with basePath", () => {
    expect(resolveBasePath("", "/repository")).toBe("/repository/");
  });

  it("handles empty slug with empty basePath", () => {
    expect(resolveBasePath("", "")).toBe("/");
  });

  it("falls back to getBasePath() when no basePath argument (server-side returns empty)", () => {
    expect(resolveBasePath("page")).toBe("/page");
  });
});

describe("slugifyPath", () => {
  it("replaces spaces with hyphens", () => {
    expect(slugifyPath("Arcanist's Folly")).toBe("arcanist's-folly");
  });

  it("replaces ampersands with -and-", () => {
    expect(slugifyPath("Arts & Crafts")).toBe("arts--and--crafts");
  });

  it("replaces percent with -percent", () => {
    expect(slugifyPath("100%")).toBe("100-percent");
  });

  it("removes question marks and hash signs", () => {
    expect(slugifyPath("What?#Section")).toBe("whatsection");
  });

  it("handles multi-segment paths", () => {
    expect(slugifyPath("Compendium/Species/Ratkin/Deific Exaltation")).toBe(
      "compendium/species/ratkin/deific-exaltation",
    );
  });

  it("strips trailing slashes", () => {
    expect(slugifyPath("folder/")).toBe("folder");
  });

  it("lowercases for case-insensitive matching (Obsidian parity)", () => {
    expect(slugifyPath("Compendium/Species/Dryad/Apple")).toBe("compendium/species/dryad/apple");
  });

  it('removes filesystem-illegal characters (< > : " | *)', () => {
    expect(slugifyPath("Alias with <illegal> chars")).toBe("alias-with-illegal-chars");
  });

  it("removes colons and pipes", () => {
    expect(slugifyPath("Title: Subtitle | Part")).toBe("title-subtitle--part");
  });

  it("removes asterisks and quotes", () => {
    expect(slugifyPath('What is "AI"*')).toBe("what-is-ai");
  });

  it("handles mixed illegal characters across path segments", () => {
    expect(slugifyPath("Guides/X-Men: First Class/Notes <draft>")).toBe(
      "guides/x-men-first-class/notes-draft",
    );
  });
});

describe("splitAnchor", () => {
  it("slugifies heading anchors", () => {
    const [fp, anchor] = splitAnchor("page#My Heading");
    expect(fp).toBe("page");
    expect(anchor).toBe("#my-heading");
  });

  it("keeps ^ and lowercases block references", () => {
    const [fp, anchor] = splitAnchor("page#^MyBlock123");
    expect(fp).toBe("page");
    expect(anchor).toBe("#^myblock123");
  });

  it("keeps ^ and lowercases complex block reference IDs", () => {
    const [fp, anchor] = splitAnchor("page#^CB-A34B78B4ICqt6zX6xBDAh6CT-47-927-1034");
    expect(fp).toBe("page");
    expect(anchor).toBe("#^cb-a34b78b4icqt6zx6xbdah6ct-47-927-1034");
  });

  it("gives a block and a heading of the same name different anchors", () => {
    expect(splitAnchor("page#^para-1")[1]).toBe("#^para-1");
    expect(splitAnchor("page#Para 1")[1]).toBe("#para-1");
  });

  it("returns empty anchor when no # present", () => {
    const [fp, anchor] = splitAnchor("page");
    expect(fp).toBe("page");
    expect(anchor).toBe("");
  });

  it("passes PDF anchors through unchanged", () => {
    const [fp, anchor] = splitAnchor("doc.pdf#page=5");
    expect(fp).toBe("doc.pdf");
    expect(anchor).toBe("#page=5");
  });
});

describe("slugHeading", () => {
  it("matches github-slugger / rehype-slug ids", () => {
    expect(slugHeading("My Heading")).toBe("my-heading");
    expect(slugHeading("Colon:unspaced")).toBe("colonunspaced");
    expect(slugHeading("Range 1--2")).toBe("range-1--2");
    expect(slugHeading("The crosswalk's identifier contract")).toBe(
      "the-crosswalks-identifier-contract",
    );
  });

  // quartz-community/crawl-links#4
  it("keeps non-Latin letters and digits", () => {
    expect(slugHeading("监听 127.0.0.1（推荐）")).toBe("监听-127001推荐");
  });

  it("is idempotent on its own output", () => {
    for (const text of ["My Heading", "监听 127.0.0.1（推荐）", "Range 1--2", "a_b-c"]) {
      expect(slugHeading(slugHeading(text))).toBe(slugHeading(text));
    }
  });

  it("gives the anchor splitAnchor gives", () => {
    expect(splitAnchor("page#监听 127.0.0.1（推荐）")[1]).toBe(
      "#" + slugHeading("监听 127.0.0.1（推荐）"),
    );
  });
});

describe("HeadingSlugger", () => {
  it("numbers repeated headings like rehype-slug", () => {
    const slugger = new HeadingSlugger();
    expect(["Foo", "Foo", "Foo 1", "Foo"].map((t) => slugger.slug(t))).toEqual([
      "foo",
      "foo-1",
      "foo-1-1",
      "foo-2",
    ]);
    slugger.reset();
    expect(slugger.slug("Foo")).toBe("foo");
  });
});

describe("obsidianHeadingAnchor", () => {
  // quartz-community/crawl-links#10
  it("replaces the characters Obsidian drops from heading anchors with spaces", () => {
    expect(obsidianHeadingAnchor("Colon:unspaced")).toBe("Colon unspaced");
    expect(obsidianHeadingAnchor("A | B")).toBe("A B");
    expect(obsidianHeadingAnchor("x^y#z\\w")).toBe("x y z w");
    expect(obsidianHeadingAnchor("  Plain heading ")).toBe("Plain heading");
  });

  it("slugs to the anchor a link written by Obsidian resolves to", () => {
    expect(slugHeading(obsidianHeadingAnchor("Colon:unspaced"))).toBe(
      splitAnchor("b#Colon unspaced")[1].slice(1),
    );
  });
});

describe("resolveAnchorHref", () => {
  const ids = new Set([
    "监听-127001推荐",
    "colonunspaced",
    "colon-unspaced",
    "^block1",
    "Mixed Id",
    "para-1",
  ]);

  // quartz-community/crawl-links#4
  it("slugs an anchor written as the heading's text", () => {
    expect(resolveAnchorHref("#监听 127.0.0.1（推荐）", ids)).toBe("#监听-127001推荐");
    expect(
      resolveAnchorHref("#%E7%9B%91%E5%90%AC%20127.0.0.1%EF%BC%88%E6%8E%A8%E8%8D%90%EF%BC%89", ids),
    ).toBe("#监听-127001推荐");
    expect(resolveAnchorHref("#Colon unspaced", ids)).toBe("#colon-unspaced");
  });

  it("leaves an anchor that already names an id unchanged", () => {
    expect(resolveAnchorHref("#colonunspaced", ids)).toBe("#colonunspaced");
    expect(resolveAnchorHref("#Mixed%20Id", ids)).toBe("#Mixed%20Id");
  });

  it("points a block reference at the block's id", () => {
    expect(resolveAnchorHref("#^block1", ids)).toBe("#^block1");
    expect(resolveAnchorHref("#^BLOCK1", ids)).toBe("#^block1");
    expect(resolveAnchorHref("#%5Eblock1", ids)).toBe("#%5Eblock1");
  });

  it("never points a block reference at a heading of the same name", () => {
    expect(resolveAnchorHref("#^para-1", ids)).toBe("#^para-1");
    expect(resolveAnchorHref("#^Para-1", ids)).toBe("#^para-1");
    expect(resolveAnchorHref("#Para 1", ids)).toBe("#para-1");
  });

  it("leaves anchors that name no id unchanged", () => {
    expect(resolveAnchorHref("#", ids)).toBe("#");
    expect(resolveAnchorHref("#!!!", ids)).toBe("#!!!");
    expect(resolveAnchorHref("#%E0%A4%A", ids)).toBe("#%E0%A4%A");
    expect(resolveAnchorHref("#Added Later", ids)).toBe("#Added Later");
    // a block that isn't (yet) on the page: its anchor, lowercased like block ids
    expect(resolveAnchorHref("#^Block2", ids)).toBe("#^block2");
  });
});

describe("transformInternalLink", () => {
  // Obsidian 1.15.0: link paths are NFC, and a path that is not valid percent-encoding is an
  // external link (the caller's call, via linkPathDecodes), never a thrown URIError
  it("resolves a decomposed (NFD) path to the composed slug", () => {
    expect(transformInternalLink("cafe\u0301.md")).toBe("./caf\u00e9");
    expect(slugifyFilePath("cafe\u0301.md" as FilePath)).toBe("caf\u00e9");
  });

  it("does not throw on a path that is not valid percent-encoding", () => {
    expect(() => transformInternalLink("a%E2.md")).not.toThrow();
    expect(linkPathDecodes("%zz")).toBe(false);
    expect(linkPathDecodes("a%E2.md")).toBe(false);
    expect(linkPathDecodes("caf%C3%A9.md#%zz")).toBe(true);
    expect(linkPathDecodes("../x:y")).toBe(true);
  });

  it("returns folder path for folder note convention (same-name parent)", () => {
    expect(transformInternalLink("characters/characters")).toBe("./characters/");
  });

  it("returns folder path for folder note with spaces", () => {
    expect(transformInternalLink("My Folder/My Folder")).toBe("./my-folder/");
  });

  it("returns folder path for deep folder note", () => {
    expect(transformInternalLink("a/b/c/d/d")).toBe("./a/b/c/d/");
  });

  it("preserves explicit trailing slash", () => {
    expect(transformInternalLink("tags/")).toBe("./tags/");
  });

  it("returns folder path for explicit index", () => {
    expect(transformInternalLink("content/index")).toBe("./content/");
  });

  it("does not add trailing slash for regular nested links", () => {
    expect(transformInternalLink("My Folder/My Note")).toBe("./my-folder/my-note");
  });

  it("handles spaces in nested paths", () => {
    expect(transformInternalLink("content/with spaces")).toBe("./content/with-spaces");
  });

  it("handles anchor on folder note link", () => {
    expect(transformInternalLink("My Folder/My Folder#heading")).toBe("./my-folder/#heading");
  });

  it("lowercases block reference anchor", () => {
    expect(transformInternalLink("Note#^MyBlock123")).toBe("./note#^myblock123");
  });

  it("handles percent-encoded spaces", () => {
    expect(transformInternalLink("My%20Folder/My%20Note")).toBe("./my-folder/my-note");
  });

  it("handles simple single-segment link", () => {
    expect(transformInternalLink("My Note")).toBe("./my-note");
  });

  it("returns dot for empty input", () => {
    expect(transformInternalLink("")).toBe(".");
  });
});

describe("transformLink", () => {
  const allSlugs = [
    "a/b/c",
    "a/b/d",
    "a/b/index",
    "e/f",
    "e/g/h",
    "index",
    "a/test.png",
  ] as FullSlug[];

  // quartz-community/utils#6
  describe("relative", () => {
    const opts: TransformOptions = { strategy: "relative", allSlugs };

    it("resolves a folder note named by its own file name from inside it", () => {
      expect(transformLink("notes/topic/index" as FullSlug, "./Topic.md#Topic Section", opts)).toBe(
        "./#topic-section",
      );
    });

    it("resolves a folder note from a sibling note in its folder", () => {
      expect(transformLink("notes/topic/other" as FullSlug, "Topic.md", opts)).toBe("./");
      expect(transformLink("notes/topic/other" as FullSlug, "./Topic.md", opts)).toBe("./");
    });

    it("resolves a folder note through ../", () => {
      expect(transformLink("notes/a/source" as FullSlug, "../topic/Topic.md", opts)).toBe(
        "../topic/",
      );
      expect(transformLink("notes/a/source" as FullSlug, "../../notes/topic/Topic.md", opts)).toBe(
        "../../notes/topic/",
      );
    });

    it("resolves a folder note with spaces and percent-encoding", () => {
      expect(transformLink("notes/my-topic/index" as FullSlug, "./My%20Topic.md#A%20B", opts)).toBe(
        "./#a-b",
      );
    });

    it("leaves other relative links unchanged", () => {
      expect(transformLink("notes/topic/index" as FullSlug, "./Other.md", opts)).toBe("./other");
      expect(transformLink("notes/a/source" as FullSlug, "../b/c.md", opts)).toBe("../b/c");
      expect(transformLink("notes/topic/index" as FullSlug, "./topic.png", opts)).toBe(
        "./topic.png",
      );
      expect(transformLink("index" as FullSlug, "Topic.md", opts)).toBe("./topic");
    });
  });

  describe("absolute", () => {
    const opts: TransformOptions = { strategy: "absolute", allSlugs };

    it("resolves from a/b/c", () => {
      const cur = "a/b/c" as FullSlug;
      expect(transformLink(cur, "a/b/d", opts)).toBe("../../a/b/d");
      expect(transformLink(cur, "a/b/index", opts)).toBe("../../a/b/");
      expect(transformLink(cur, "e/f", opts)).toBe("../../e/f");
      expect(transformLink(cur, "index", opts)).toBe("../../");
    });

    it("resolves from a/b/index (explicit index slug)", () => {
      const cur = "a/b/index" as FullSlug;
      expect(transformLink(cur, "a/b/d", opts)).toBe("../../a/b/d");
      expect(transformLink(cur, "a/b", opts)).toBe("../../a/b");
      expect(transformLink(cur, "index", opts)).toBe("../../");
    });

    it("resolves from a/b (folder page without /index suffix) same as a/b/index", () => {
      const cur = "a/b" as FullSlug;
      expect(transformLink(cur, "a/b/d", opts)).toBe("../../a/b/d");
      expect(transformLink(cur, "index", opts)).toBe("../../");
    });

    it("resolves from index", () => {
      const cur = "index" as FullSlug;
      expect(transformLink(cur, "index", opts)).toBe("./");
      expect(transformLink(cur, "a/b/c", opts)).toBe("./a/b/c");
      expect(transformLink(cur, "a/b/index", opts)).toBe("./a/b/");
    });
  });

  describe("shortest", () => {
    const opts: TransformOptions = { strategy: "shortest", allSlugs };

    it("resolves unique filenames from a/b/c", () => {
      const cur = "a/b/c" as FullSlug;
      expect(transformLink(cur, "d", opts)).toBe("../../a/b/d");
      expect(transformLink(cur, "h", opts)).toBe("../../e/g/h");
      expect(transformLink(cur, "index", opts)).toBe("../../");
    });

    it("resolves a folder note by its folder name", () => {
      // slugifyFilePath gives a/b/b.md the slug a/b/index, per Obsidian folder-note convention
      const cur = "a/b/c" as FullSlug;
      expect(transformLink(cur, "b", opts)).toBe("../../a/b/");
    });

    it("prefers a real file over a folder note of the same name", () => {
      const withCollision = [...allSlugs, "archive/b"] as FullSlug[];
      const collisionOpts: TransformOptions = {
        strategy: "shortest",
        allSlugs: withCollision,
      };
      const cur = "a/b/c" as FullSlug;
      expect(transformLink(cur, "b", collisionOpts)).toBe("../../archive/b");
    });

    it("resolves from a/b/index (explicit index slug)", () => {
      const cur = "a/b/index" as FullSlug;
      expect(transformLink(cur, "d", opts)).toBe("../../a/b/d");
      expect(transformLink(cur, "h", opts)).toBe("../../e/g/h");
      expect(transformLink(cur, "index", opts)).toBe("../../");
    });

    it("resolves from a/b (folder page without /index suffix) same as a/b/index", () => {
      const cur = "a/b" as FullSlug;
      expect(transformLink(cur, "d", opts)).toBe("../../a/b/d");
      expect(transformLink(cur, "h", opts)).toBe("../../e/g/h");
      expect(transformLink(cur, "index", opts)).toBe("../../");
    });

    it("resolves from index", () => {
      const cur = "index" as FullSlug;
      expect(transformLink(cur, "d", opts)).toBe("./a/b/d");
      expect(transformLink(cur, "h", opts)).toBe("./e/g/h");
      expect(transformLink(cur, "index", opts)).toBe("./");
    });
  });

  // Expected values follow Obsidian 1.15.1 (app.metadataCache.getFirstLinkpathDest), asked in
  // a vault with these notes, plus a root `current.md` for the cases that say so.
  describe("resolves like Obsidian", () => {
    const vault = [
      "index",
      "projects/alpha/index",
      "projects/alpha/current",
      "projects/alpha/sub/deep",
      "projects/beta/index",
      "projects/beta/current",
      "folder/index",
      "folder/special",
      "notes/unique",
    ] as FullSlug[];
    const shortest: TransformOptions = { strategy: "shortest", allSlugs: vault };
    const absolute: TransformOptions = { strategy: "absolute", allSlugs: vault };

    it("a ./ target is in the linking page's folder (#2725)", () => {
      for (const opts of [shortest, absolute]) {
        // folder/index, not the home page
        expect(transformLink("folder/special" as FullSlug, "./index", opts)).toBe("./");
        expect(transformLink("folder/special" as FullSlug, "./index.md#a", opts)).toBe("./#a");
        expect(transformLink("projects/alpha/index" as FullSlug, "./current.md", opts)).toBe(
          "./current",
        );
        expect(transformLink("projects/alpha/index" as FullSlug, "./sub/deep", opts)).toBe(
          "./sub/deep",
        );
        // from a folder page served without /index
        expect(transformLink("projects/alpha" as FullSlug, "./current", opts)).toBe("./current");
      }
    });

    it("of several pages with the name, the one in the linking page's folder", () => {
      const cur = "projects/alpha/index" as FullSlug;
      const alpha = "../../projects/alpha/current";
      expect(transformLink(cur, "current", shortest)).toBe(alpha);
      expect(transformLink(cur, "current.md", shortest)).toBe(alpha);
      expect(transformLink(cur, "current#a", shortest)).toBe(`${alpha}#a`);
      expect(transformLink("projects/beta/index" as FullSlug, "current", shortest)).toBe(
        "../../projects/beta/current",
      );
      // a partial path still names its own page
      expect(transformLink(cur, "beta/current", shortest)).toBe("../../projects/beta/current");
    });

    it("a page at the target's path from the vault root comes before the linking page's folder", () => {
      const withRoot: TransformOptions = {
        strategy: "shortest",
        allSlugs: [...vault, "current" as FullSlug],
      };
      expect(transformLink("projects/alpha/index" as FullSlug, "current", withRoot)).toBe(
        "../../current",
      );
      expect(transformLink("projects/alpha/index" as FullSlug, "index", shortest)).toBe("../../");
    });

    it("a partial path matching several pages: the one in the linking page's folder", () => {
      const partial: TransformOptions = {
        strategy: "shortest",
        allSlugs: [...vault, "x/a/index", "x/a/note", "y/a/note"] as FullSlug[],
      };
      expect(transformLink("y/a/note" as FullSlug, "a/note", partial)).toBe("../../y/a/note");
      expect(transformLink("x/a/index" as FullSlug, "a/note", partial)).toBe("../../x/a/note");
      expect(transformLink("x/a/index" as FullSlug, "note", partial)).toBe("../../x/a/note");
    });

    it("a target starting with / is a path from the root, not matched by name", () => {
      const cur = "projects/alpha/index" as FullSlug;
      expect(transformLink(cur, "/current", shortest)).toBe("../../current");
      expect(transformLink(cur, "/projects/beta/current", shortest)).toBe(
        "../../projects/beta/current",
      );
    });

    it("a relative target that names no page is resolved as the path it leads to", () => {
      // folder/special: ../beta/current leads to beta/current, a partial path
      expect(transformLink("folder/special" as FullSlug, "../beta/current.md", shortest)).toBe(
        "../projects/beta/current",
      );
      // from the root, ./sub/deep is the partial path sub/deep
      expect(transformLink("index" as FullSlug, "./sub/deep.md", shortest)).toBe(
        "./projects/alpha/sub/deep",
      );
      // in the page's folder: the relative link as it is
      expect(transformLink("folder/special" as FullSlug, "./nothing", shortest)).toBe("./nothing");
      // the joined path is resolved from where the ../s lead: ../../current from
      // projects/alpha is `current` from the root, where no folder is preferred: the shortest
      expect(transformLink("projects/alpha/index" as FullSlug, "../../current", shortest)).toBe(
        "../../projects/beta/current",
      );
      // plugins' links built with pathToRoot are left alone
      expect(transformLink("projects/alpha/index" as FullSlug, "../../tags/x", shortest)).toBe(
        "../../tags/x",
      );
    });

    it("of several pages with the name, none in the linking page's folder: the shortest path", () => {
      // Obsidian sorts candidates by path length (projects/beta/current is one shorter)
      expect(transformLink("notes/unique" as FullSlug, "current", shortest)).toBe(
        "../projects/beta/current",
      );
      expect(transformLink("projects/alpha/sub/deep" as FullSlug, "current", shortest)).toBe(
        "../../../projects/beta/current",
      );
    });
  });

  // Obsidian 1.15.1's answers in a vault with these notes (MetadataCache.getLinkpathDest)
  describe("prefers pages under the linking page's folder, then the shortest path", () => {
    const vault = [
      "index",
      "projects/notes",
      "projects/alpha/index",
      "projects/alpha/current",
      "projects/alpha/sub/deep",
      "projects/beta/current",
      "projects/alpha2/current",
      "projects/longername/x/current",
      "other/sub/deep",
      "o/current",
      "lib/a/note",
      "lib/b/c/a/note",
    ] as FullSlug[];
    const opts: TransformOptions = { strategy: "shortest", allSlugs: vault };
    const link = (src: string, target: string) => transformLink(src as FullSlug, target, opts);

    it("from the root: the shortest path", () => {
      expect(link("index", "current")).toBe("./o/current");
      expect(link("index", "sub/deep")).toBe("./other/sub/deep");
      expect(link("index", "note")).toBe("./lib/a/note");
    });

    it("pages in subfolders of the linking page's folder come first", () => {
      // o/current is shorter, but outside projects/
      expect(link("projects/notes", "current")).toBe("../projects/beta/current");
      // other/sub/deep is shorter, but outside projects/alpha (relative mode writes `sub/deep`)
      expect(link("projects/alpha/index", "sub/deep")).toBe("../../projects/alpha/sub/deep");
      expect(link("projects/notes", "sub/deep")).toBe("../projects/alpha/sub/deep");
      expect(link("lib/b/c/a/note", "note")).toBe("../../../../lib/b/c/a/note");
      expect(link("lib/b/c/a/note", "a/note")).toBe("../../../../lib/b/c/a/note");
    });

    it("relative targets resolve from the folder their ../s lead to", () => {
      expect(link("projects/notes", "../current")).toBe("../o/current");
      // projects/current names no page, and nothing under projects/ ends with it
      expect(link("projects/alpha/index", "../current")).toBe("../current");
      expect(link("projects/notes", "./current")).toBe("./current");
      expect(link("projects/alpha/sub/deep", "../current")).toBe("../current");
    });

    it("pages of equal length: alphabetical (Obsidian's indexing order, nearly alphabetical)", () => {
      const ties: TransformOptions = {
        strategy: "shortest",
        allSlugs: ["index", "bb/tie", "aa/tie", "cc/tie"] as FullSlug[],
      };
      expect(transformLink("index" as FullSlug, "tie", ties)).toBe("./aa/tie");
    });
  });

  describe("multi-segment partial path (shortest)", () => {
    const multiSegSlugs = [
      "compendium/species/elf/wood",
      "compendium/species/elf/index",
      "compendium/species/elf/eladrin",
      "compendium/spells/index",
      "compendium/spells/bane",
      "campaigns/unnamed/people/index",
      "index",
    ] as FullSlug[];

    const opts: TransformOptions = { strategy: "shortest", allSlugs: multiSegSlugs };

    it("resolves multi-segment path species/elf/wood to unique match", () => {
      const cur = "campaigns/unnamed/people/index" as FullSlug;
      expect(transformLink(cur, "species/elf/wood", opts)).toBe(
        "../../../compendium/species/elf/wood",
      );
    });

    it("resolves multi-segment path species/elf/index to folder page", () => {
      const cur = "campaigns/unnamed/people/index" as FullSlug;
      expect(transformLink(cur, "species/elf/index", opts)).toBe(
        "../../../compendium/species/elf/",
      );
    });

    it("falls back to absolute when multi-segment path has no match", () => {
      const cur = "index" as FullSlug;
      expect(transformLink(cur, "species/elf/nosuchpage", opts)).toBe("./species/elf/nosuchpage");
    });

    it("resolves single-segment name that is unique", () => {
      const cur = "index" as FullSlug;
      expect(transformLink(cur, "bane", opts)).toBe("./compendium/spells/bane");
    });

    it("resolves exact full path as multi-segment match", () => {
      const cur = "index" as FullSlug;
      expect(transformLink(cur, "compendium/species/elf/eladrin", opts)).toBe(
        "./compendium/species/elf/eladrin",
      );
    });
  });

  describe("folder page bug regression", () => {
    const spellSlugs = [
      "compendium/spells/index",
      "compendium/spells/bane",
      "compendium/spells/absorb-elements",
      "compendium/species/elf/eladrin",
      "index",
    ] as FullSlug[];

    it("does not double the folder segment for absolute strategy", () => {
      const opts: TransformOptions = { strategy: "absolute", allSlugs: spellSlugs };
      const cur = "compendium/spells" as FullSlug;
      expect(transformLink(cur, "compendium/spells/bane", opts)).toBe(
        "../../compendium/spells/bane",
      );
      expect(transformLink(cur, "compendium/spells/absorb-elements", opts)).toBe(
        "../../compendium/spells/absorb-elements",
      );
    });

    it("does not double the folder segment for shortest strategy", () => {
      const opts: TransformOptions = { strategy: "shortest", allSlugs: spellSlugs };
      const cur = "compendium/spells" as FullSlug;
      expect(transformLink(cur, "bane", opts)).toBe("../../compendium/spells/bane");
      expect(transformLink(cur, "absorb-elements", opts)).toBe(
        "../../compendium/spells/absorb-elements",
      );
    });

    it("matches explicit index slug behavior", () => {
      const opts: TransformOptions = { strategy: "absolute", allSlugs: spellSlugs };
      const fromFolder = "compendium/spells" as FullSlug;
      const fromIndex = "compendium/spells/index" as FullSlug;
      expect(transformLink(fromFolder, "compendium/spells/bane", opts)).toBe(
        transformLink(fromIndex, "compendium/spells/bane", opts),
      );
    });

    it("does not affect non-folder pages", () => {
      const opts: TransformOptions = { strategy: "absolute", allSlugs: spellSlugs };
      const cur = "compendium/spells/bane" as FullSlug;
      expect(transformLink(cur, "compendium/spells/absorb-elements", opts)).toBe(
        "../../compendium/spells/absorb-elements",
      );
    });
  });
});

describe("normalizeHastElement", () => {
  const makeEl = (href: string, tagName = "a"): HastElement => ({
    type: "element",
    tagName,
    properties: { href },
    children: [{ type: "text", value: "link" }],
  });

  it("rebases a relative href when embedding deeper content into shallower context", () => {
    const el = makeEl("../layout#page-frames");
    const out = normalizeHastElement(
      el,
      "canvas.canvas" as FullSlug,
      "plugins/canvaspage" as FullSlug,
    );
    const href = out.properties!.href as string;
    expect(
      new URL(href, "https://example.com/canvas.canvas").pathname +
        new URL(href, "https://example.com/canvas.canvas").hash,
    ).toBe("/layout#page-frames");
  });

  it("rebases a relative href when embedding shallower content into deeper context", () => {
    const el = makeEl("./sibling");
    const out = normalizeHastElement(
      el,
      "features/canvas" as FullSlug,
      "canvas.canvas" as FullSlug,
    );
    const href = out.properties!.href as string;
    expect(new URL(href, "https://example.com/features/canvas").pathname).toBe("/sibling");
  });

  it("produces a href that resolves identically when curBase equals newBase", () => {
    const el = makeEl("./foo");
    const out = normalizeHastElement(el, "index" as FullSlug, "index" as FullSlug);
    const href = out.properties!.href as string;
    expect(new URL(href, "https://example.com/").pathname).toBe("/foo");
  });

  it("preserves anchor fragments", () => {
    const el = makeEl("../target#section-two");
    const out = normalizeHastElement(el, "a/b" as FullSlug, "a/b/c" as FullSlug);
    const href = out.properties!.href as string;
    const url = new URL(href, "https://example.com/a/b");
    expect(url.hash).toBe("#section-two");
  });

  it("passes absolute URLs through unchanged", () => {
    const el = makeEl("https://example.com/external");
    const out = normalizeHastElement(el, "index" as FullSlug, "other" as FullSlug);
    expect(out.properties!.href).toBe("https://example.com/external");
  });

  it("passes root-relative URLs through unchanged", () => {
    const el = makeEl("/absolute/path");
    const out = normalizeHastElement(el, "index" as FullSlug, "other" as FullSlug);
    expect(out.properties!.href).toBe("/absolute/path");
  });

  it("rebases src attributes as well as href", () => {
    const el: HastElement = {
      type: "element",
      tagName: "img",
      properties: { src: "../image.png" },
      children: [],
    };
    const out = normalizeHastElement(el, "index" as FullSlug, "deep/page" as FullSlug);
    const src = out.properties!.src as string;
    expect(new URL(src, "https://example.com/").pathname).toBe("/image.png");
  });

  it("leaves elements without href or src unchanged", () => {
    const el: HastElement = {
      type: "element",
      tagName: "p",
      properties: {},
      children: [{ type: "text", value: "plain text" }],
    };
    const out = normalizeHastElement(el, "a" as FullSlug, "b" as FullSlug);
    expect(out).toEqual(el);
  });

  it("recurses into children to rebase nested elements", () => {
    const el: HastElement = {
      type: "element",
      tagName: "p",
      properties: {},
      children: [
        { type: "text", value: "see " },
        {
          type: "element",
          tagName: "a",
          properties: { href: "../layout" },
          children: [{ type: "text", value: "layout" }],
        },
      ],
    };
    // From a page two folders deep, so a nested link left as written (`../layout`) would point
    // at /a/layout instead of /layout.
    const out = normalizeHastElement(el, "a/b/board" as FullSlug, "plugins/canvaspage" as FullSlug);
    expect(out.children[0]).toEqual({ type: "text", value: "see " });
    const innerAnchor = out.children[1] as HastElement;
    const href = innerAnchor.properties!.href as string;
    expect(new URL(href, "https://example.com/a/b/board").pathname).toBe("/layout");
  });

  it("keeps a folder note's directory when rebasing its links (index slug)", () => {
    // `folder/index` is served at /docs/folder/, so its `../other` means /docs/other.
    const el = makeEl("../other");
    const out = normalizeHastElement(el, "board" as FullSlug, "folder/index" as FullSlug);
    const href = out.properties!.href as string;
    expect(new URL(href, "https://example.com/docs/board").pathname).toBe("/docs/other");
  });

  it("rebases a nested folder note's links into a nested page", () => {
    const el = makeEl("./sibling");
    const out = normalizeHastElement(el, "x/y/board" as FullSlug, "a/b/index" as FullSlug);
    const href = out.properties!.href as string;
    expect(new URL(href, "https://example.com/docs/x/y/board").pathname).toBe("/docs/a/b/sibling");
  });

  it("matches the ordinary-page result for a non-index slug under a base path", () => {
    const el = makeEl("./install-notes");
    const out = normalizeHastElement(el, "board" as FullSlug, "guides/setup/install" as FullSlug);
    const href = out.properties!.href as string;
    expect(new URL(href, "https://example.com/docs/board").pathname).toBe(
      "/docs/guides/setup/install-notes",
    );
  });

  it("does not mutate the input element", () => {
    const el = makeEl("../layout");
    const originalHref = el.properties!.href;
    normalizeHastElement(el, "canvas.canvas" as FullSlug, "plugins/canvaspage" as FullSlug);
    expect(el.properties!.href).toBe(originalHref);
  });
});

describe("slug options: stripDiacritics", () => {
  afterEach(() => setSlugOptions(undefined));
  const slug = (fp: string) => slugifyFilePath(fp as FilePath);

  it("is off by default: slugs keep their diacritics", () => {
    expect(getSlugOptions()).toEqual({});
    expect(slug("české/Čeština.md")).toBe("české/čeština");
    expect(slugTag("čeština")).toBe("čeština");
  });

  it("strips diacritics from paths, tags and link targets", () => {
    setSlugOptions({ stripDiacritics: true });
    expect(slug("české/Čeština.md")).toBe("ceske/cestina");
    expect(slug("Příliš žluťoučký kůň.md")).toBe("prilis-zlutoucky-kun");
    expect(slug("Tiếng Việt.md")).toBe("tieng-viet");
    expect(slug("c\u030ceština.md")).toBe("cestina"); // decomposed (macOS) file names
    expect(slug("obrázek.PNG")).toBe("obrazek.PNG");
    expect(slugTag("téma/podtéma")).toBe("tema/podtema");
    const opts: TransformOptions = {
      strategy: "shortest",
      allSlugs: ["ceske/cestina", "index"] as FullSlug[],
    };
    expect(transformLink("index" as FullSlug, "Čeština", opts)).toBe("./ceske/cestina");
  });

  it("folds Latin letters without a decomposition to ASCII", () => {
    setSlugOptions({ stripDiacritics: true });
    expect(slug("Łódź ø ß.md")).toBe("lodz-o-ss");
    expect(slug("Straße/Æble Œuvre.md")).toBe("strasse/aeble-oeuvre");
    expect(slug("Đakovo Þórshöfn Ħamrun.md")).toBe("dakovo-thorshofn-hamrun");
    expect(slug("İstanbul ılık.md")).toBe("istanbul-ilik"); // Turkish dotted and dotless i
    expect(slugTag("Grüße/Smørrebrød")).toBe("grusse/smorrebrod");
  });

  it("leaves other scripts as written: their slugs are percent-encoded either way", () => {
    setSlugOptions({ stripDiacritics: true });
    expect(slug("Мой ёжик.md")).toBe("мой-ёжик"); // й and ё are letters of their own
    expect(slug("Україна.md")).toBe("україна");
    expect(slug("Ελληνικά.md")).toBe("ελληνικά");
    expect(slug("한국어.md")).toBe("한국어");
    expect(slug("がぎぐ.md")).toBe("がぎぐ");
    expect(slug("हिन्दी.md")).toBe("हिन्दी");
    expect(slug("ภาษาไทย.md")).toBe("ภาษาไทย");
    expect(slug("שָׁלוֹם.md")).toBe("שָׁלוֹם");
    expect(slug("مُحَمَّد.md")).toBe("مُحَمَّد");
    expect(slug("日本語/中文.md")).toBe("日本語/中文");
  });

  it("handles mixed and unusual input", () => {
    setSlugOptions({ stripDiacritics: true });
    expect(slug("Café в Москве.md")).toBe("cafe-в-москве"); // per letter, not per name
    expect(slug("a\u1ab0b v\u20d7.md")).toBe("ab-v"); // marks outside U+0300–U+036F
    expect(slug("\u0301x.md")).toBe("\u0301x"); // a mark with no letter before it stays
    expect(slug("👍🏽 👨‍👩‍👧.md")).toBe("👍🏽-👨‍👩‍👧");
    expect(slug("ﬁle.md")).toBe("ﬁle"); // compatibility forms are not folded
    expect(slug("résumé.md")).toBe(slug("resume.md")); // collisions are possible (Quartz warns)
  });

  it("is idempotent and agrees for composed and decomposed input", () => {
    setSlugOptions({ stripDiacritics: true });
    for (const name of ["Příliš žluťoučký kůň", "Łódź", "Мой ёжик", "Tiếng Việt", "Ελληνικά"]) {
      const once = slug(`${name}.md`);
      expect(slug(`${once}.md`)).toBe(once);
      expect(slug(`${name.normalize("NFD")}.md`)).toBe(once);
    }
  });

  it("is shared through globalThis, so separate copies of the package agree", () => {
    setSlugOptions({ stripDiacritics: true });
    const key = Symbol.for("@quartz-community/utils/slugOptions");
    expect((globalThis as Record<symbol, unknown>)[key]).toEqual({ stripDiacritics: true });
  });

  it("stripDiacritics keeps case and recomposes", () => {
    expect(stripDiacritics("Čeština ŁÓDŹ")).toBe("Cestina LODZ");
    expect(stripDiacritics("Ελληνικά")).toBe("Ελληνικά");
    expect(stripDiacritics("가")).toBe("가");
  });

  it("folds every letter in the fold table, lower- and uppercase", () => {
    // these letters have no canonical decomposition, so only the table turns them into ASCII
    expect(stripDiacritics("ł Ł ø Ø đ Đ ð Ð ħ Ħ ŧ Ŧ ŀ Ŀ ı ƚ ƀ ɨ ʉ ß ẞ æ Æ œ Œ þ Þ")).toBe(
      "l L o O d D d D h H t T l L i l b i u ss SS ae AE oe OE th Th",
    );
    setSlugOptions({ stripDiacritics: true });
    expect(slug("Ŀŀ ƚƀɨʉ ẞþ.md")).toBe("ll-lbiu-ssth");
  });
});

describe("transformLink with a changing allSlugs", () => {
  // Plugins add slugs to ctx.allSlugs in place while parsing (aliases, permalinks), between links.
  it("finds a slug pushed after an earlier link", () => {
    const allSlugs = ["a/one", "b/two"] as FullSlug[];
    const opts = { strategy: "shortest" as const, allSlugs };
    // no page named three yet: from the root
    expect(transformLink("a/one" as FullSlug, "three", opts)).toBe("../three");
    allSlugs.push("c/three" as FullSlug);
    expect(transformLink("a/one" as FullSlug, "three", opts)).toBe("../c/three");
  });

  it("sees a slug replaced in place, the length unchanged", () => {
    const allSlugs = ["a/one", "c/three"] as FullSlug[];
    const opts = { strategy: "shortest" as const, allSlugs };
    expect(transformLink("a/one" as FullSlug, "three", opts)).toBe("../c/three");
    allSlugs.splice(0, allSlugs.length, "a/one" as FullSlug, "d/three" as FullSlug);
    expect(transformLink("a/one" as FullSlug, "three", opts)).toBe("../d/three");
  });
});
