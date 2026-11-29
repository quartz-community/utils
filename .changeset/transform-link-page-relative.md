---
"@quartz-community/utils": patch
---

`transformLink` resolves a Markdown file link (`current.md`, `./notes/a.md`) against the linking page's folder first under the `shortest` strategy, and uses that page when it exists. A file name shared by several folders, such as `index.md` or `current.md`, no longer falls back to a path from the vault root, which pointed every such link at a page that does not exist. Wikilink-style names without `.md` keep the shortest-path search.
