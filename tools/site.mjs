import { read } from "./html.mjs";
export const { origin, pages, course } = JSON.parse(
  read("tools/data/site.json"),
);
export const entries = [...pages, course];
export const file = (p) => p.url.slice(1) + "index.html";
export const two = (i) => String(i + 1).padStart(2, "0");
course.crumbs = [pages.find((p) => p.url === "/courses/")];
for (const [i, t] of course.topics.entries()) {
  t.number = two(i);
  t.crumbs = [...course.crumbs, course];
  entries.push(t);
  for (const [j, l] of [...t.lessons, ...t.resources].entries()) {
    l.topic = t;
    l.crumbs = [...t.crumbs, t];
    if (l.url.includes("/exercises/") && !l.url.endsWith("/exercises/"))
      l.crumbs.push(t.resources.find((r) => r.url.endsWith("/exercises/")));
    if (j < t.lessons.length || l.url.endsWith("/exercises/"))
      l.number = i + 1 + "." + (j + 1);
    entries.push(l);
  }
}
export const isCourse = (p) => !!p.crumbs;
export const imageKey = (p) =>
  p.topic?.number ||
  (p.lessons ? p.number : isCourse(p) ? "course" : p.name.replaceAll(" ", "-"));
