---
"@quartz-community/utils": patch
---

`transformLink`: a target written with `./` (`[[./index]]`, `[[./sibling]]`, `[x](./sibling.md)`) is resolved against the linking page's folder under every link-resolution strategy, as `../` targets already were and as Obsidian does. Under `shortest` and `absolute`, the `./` was dropped and the rest resolved from the site root, so `[[./index]]` in `folder/note` linked to the site's home page (jackyzha0/quartz#2725). Targets without `./` resolve as before.
