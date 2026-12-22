# Archie-C.github.io

The personal site, deep learning materials, revision app and presentations are
served directly from this repository at the domain root. GitHub Pages serves
the committed HTML. Node is only required for authoring and tests.

## Local development

Use Node 24 and Git. From the repository root run

```sh
npm ci
npm run dev
```

Open [the preview](http://127.0.0.1:8000/). The server binds to loopback.
Set the PORT environment variable to use another port. The watcher refreshes
generated files when templates, configuration or index pages change. Reload
the browser to see the result. For a build-free preview of committed files
run `python a-level/tools/serve.py` from the root.

## LaTeX and PDFs

With `latexmk` and `pdflatex` installed, compile a document from the root:

```sh
npm run tex -- latex/example.tex
```

The PDF is written to `latex/build/example.pdf`. Use `npm run tex:watch --
latex/example.tex` to rebuild while editing. VS Code users can install the
recommended LaTeX Workshop extension for builds on save and a PDF preview.
See the [LaTeX instructions](latex/README.md) for setup, new documents and
publishing PDFs on the site.

## Editing pages

Edit content directly in its HTML file. The build replaces only regions
between matching `<!-- site:NAME -->` and `<!-- /site:NAME -->` comments.
Keep the markers intact. Changes inside them belong in the templates under
`tools/templates/` or the [site configuration](tools/data/site.json).
Shared fonts, design tokens, layout and focus styles live in `design_system/`.
Keep lesson-specific scripts and assets alongside their lesson.

1. To add a lesson, copy an existing lesson index at the same depth into a
   descriptive directory under its topic. Replace the article, local scripts
   and any section links. Keep the header, lesson list, position and sequence
   markers. Use stable IDs on headings for direct links from search.
2. Register its root-relative URL ending in a slash in the topic's ordered
   `lessons` array. Supply the title, unique description, summary and status.
   The optional `live` flag highlights a status. Enable `analytics` only on
   pages intended to use the existing Cloudflare beacon.
3. For a new topic, copy a topic overview with the outline markers and add
   its entry under `course.topics`. Put exercises before their child resources
   and include only published resources. Update the authored course overview
   prose and contextual links where relevant.
4. Run `npm run build`. Review the generated navigation, search results,
   social cards, robots.txt and sitemap. Search loads its static index on
   first use and ranks titles and section headings ahead of body text.
5. Commit both the source edits and generated files. Keep existing URLs,
   download names and section IDs stable for students with saved links.

The [slide instructions](slides/README.md) cover the separate Python deck
generators. Run the website build after regenerating a deck. The regression
download and presentation source currently use different mathematical
notation. Review their content differences before replacing the published
download. The website build leaves that standalone HTML intact.

## Verification and publishing

| Command | Purpose |
| --- | --- |
| `npm run build` | Refresh generated regions, metadata, assets and indexes |
| `npm run check` | Check freshness, local links, anchors, metadata and reachability |
| `npm test` | Run checks and browser tests with network requests isolated |
| `node tools/decks.mjs` | Test slide deep links and keyboard controls with CDN access |

Install the test browser once with `npx playwright install chromium` if
Chrome is unavailable on Windows or when running on Linux or macOS.
Browser screenshots and measurements go in the ignored `.cache/site/`
directory. The main browser test uses the local KaTeX distribution for
math layout. The optional slide test accepts an additional downloaded HTML
path as an argument. Follow the [revision verification instructions](a-level/docs/verification.md)
for the separate student, administrator, database and worker suites.

The Site checks workflow validates pushes and pull requests. Publication
continues through the existing Pages branch settings. The root `.nojekyll`
file disables Jekyll processing, so do not depend on Jekyll exclusions or
indexing directives to keep files private. Keep secrets and student data
outside the published repository. Change `origin` in the site configuration
when changing production domains and review the slide export URL too.
