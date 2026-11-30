---
"@quartz-community/utils": patch
---

`transformLink` resolves links as Obsidian does (`MetadataCache.getLinkpathDest`):

- A target written with `./` is relative to the linking page under every strategy: `[[./index]]` in `folder/special` links to `folder/index`, not the home page.
- Under `shortest`, when several pages match a name or partial path and none is at that path from the root, pages under the linking page's folder (subfolders included) come first, then the shortest path: `[Status](current.md)` in `projects/alpha/index` links to `projects/alpha/current` when other folders have a `current.md` too. Before, such links pointed to a path from the root that usually doesn't exist. Pages of equal length are taken alphabetically (Obsidian uses the order it indexed them, which is nearly alphabetical but varies between launches).
- Under `shortest`, a `./` or `../` target that names no page is resolved as the path it leads to, from the folder its `../`s climb to: `../beta/current` in `folder/special` links to `projects/beta/current`.
- A target starting with `/` is a path from the root and is not matched by name.
