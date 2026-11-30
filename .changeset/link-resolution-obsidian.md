---
"@quartz-community/utils": patch
---

`transformLink` resolves links like Obsidian in two more cases. A target written with `./` is relative to the linking page under every strategy: `[[./index]]` in `folder/special` links to `folder/index`, not the home page. Under `shortest`, when several pages have the target's name and none is at that path from the root, the one in the linking page's folder is used: `[Status](current.md)` in `projects/alpha/index` links to `projects/alpha/current` when other folders have a `current.md` too.
