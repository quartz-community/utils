---
"@quartz-community/utils": patch
---

`transformLink` resolves links like Obsidian in more cases:

- A target written with `./` is relative to the linking page under every strategy: `[[./index]]` in `folder/special` links to `folder/index`, not the home page.
- Under `shortest`, when several pages match a name or partial path and none is at that path from the root, the one in the linking page's folder is used: `[Status](current.md)` in `projects/alpha/index` links to `projects/alpha/current` when other folders have a `current.md` too.
- Under `shortest`, a `./` or `../` target that names no page is resolved as the path it leads to: `../beta/current` in `folder/special` links to `projects/beta/current`.
- A target starting with `/` is a path from the root and is not matched by name.
