import { course, pages, two } from "../site.mjs";
import { esc } from "../html.mjs";
const link = (p, name = p.short || p.title, attrs = "") =>
  `<a href="${p.url}"${attrs}>${esc(name)}</a>`;
const numbered = (p) =>
  (p.number ? p.number + " · " : "") + (p.short || p.title);
const current = (p, l, cls = "current") =>
  p === l ? ` class="${cls}" aria-current="page"` : "";

export function rail(p) {
  return `<nav aria-label="Main navigation">
${pages.map((l) => link(l, l.name, current(p, l, "active"))).join("\n")}
</nav>`;
}
export function footer(p) {
  const cv = ["contact", "cv"].includes(p.name)
    ? ""
    : '<a href="/cv/">cv ↗</a> · ';
  return `<div class="pagefoot">
<span>archie carpenter · ${p.name === "home" ? "2026" : p.name}</span>
<span>${cv}© archie carpenter</span>
</div>`;
}
const practical = (p) => p.layout === "practical";

export function header(p) {
  const useCourseLayout = practical(p);
  const path = p.crumbs.map((l) =>
    link(l, l === course ? "Deep Learning" : l.short || l.title),
  );
  path.push(
    `<span aria-current="page">${esc(p === course ? "Deep Learning" : p.short || p.title)}</span>`,
  );
  return `<div class="${useCourseLayout ? "course-" : ""}topbar">
<a href="/" class="${useCourseLayout ? "course-" : ""}mark" aria-label="a.c - Archie Carpenter home">a<span class="dot">.</span>c</a>
<span class="${useCourseLayout ? "course-" : ""}crumb" role="navigation" aria-label="Breadcrumb">${path.join('<span class="sep" aria-hidden="true"> › </span>')}</span>
<nav class="${useCourseLayout ? "course-links" : "topbar-links"}" aria-label="Course navigation">
${link(course, "syllabus", current(p, course, "active"))}
<button type="button" class="search-open" aria-haspopup="dialog" hidden>Search</button>
<a href="/contact/">contact</a>
</nav>
</div>
<dialog id="course-search" aria-labelledby="search-label">
<form method="dialog"><label id="search-label" for="search-query">Search course materials</label><button aria-label="Close search">Close</button></form>
<input id="search-query" type="search" autocomplete="off" placeholder="Try softmax or momentum" autofocus>
<p role="status"></p><ol></ol>
</dialog>`;
}
export function lessons(p) {
  const t = p.topic;
  const context = t.lessons.includes(p)
    ? `<span class="h">course</span>
Deep Learning · ${esc(course.term)}
<span class="h">topic</span>
<div class="nav-group">${t.number} · ${esc(t.title.toLowerCase())}</div>`
    : "";
  const list = `<nav class="${practical(p) ? "course-" : ""}nav-list" aria-label="${esc(t.title)} sections">
${[...t.lessons, ...t.resources].map((l) => link(l, numbered(l), current(p, l))).join("\n")}
</nav>`;
  return `<div class="desktop-list">${context}${list}</div>
<details class="mobile-list"><summary>${esc(numbered(p))}</summary>${context}${list}</details>`;
}
export function position(p) {
  const separator = '<span class="sep">›</span>';
  return `<div class="crumb">${link(course, "syllabus")}${separator}${link(p.topic, "topic " + p.topic.number)}${separator}${p.status === "extra" ? "extra note" : "subtopic " + p.number}</div>`;
}
export function sequence(p) {
  const t = p.topic,
    i = t.lessons.indexOf(p);
  const prev = t.lessons[i - 1],
    next =
      t.lessons[i + 1] ||
      t.resources[0] ||
      course.topics[course.topics.indexOf(t) + 1];
  return `<nav class="endbar" aria-label="Lesson navigation">
${prev ? link(prev, "← " + numbered(prev)) : ""}
${link(t, "Topic overview")}
${next ? link(next, numbered(next) + " →") : link(course, "Syllabus →")}
</nav>`;
}
export function topics() {
  return course.topics
    .map(
      (t, i) => `<article class="topic-card">
<h3>${two(i)} · ${esc(t.title)}</h3>
<p>${esc(t.summary)}</p>
<div class="topic-links" aria-label="${esc(t.title)} materials">
${link(t, "Notes ↗")}
${t.resources.map((r) => link(r, r.short + " ↗")).join("\n")}
</div>
</article>`,
    )
    .join("\n");
}
export function outline(t) {
  return `<div class="subsections">
${t.lessons
  .map(
    (l) => `<article class="subsection">
<span class="num">${l.number}</span>
<div><h3 class="title">${link(l, l.title + (l.title.endsWith("?") ? "" : "."))}</h3>
<p class="desc">${esc(l.summary)}</p></div>
<span class="status${l.live ? " live" : ""}">${esc(l.status)}</span>
</article>`,
  )
  .join("\n")}
</div>`;
}
