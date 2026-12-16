import { origin, course, isCourse, imageKey } from "../site.mjs";
import { esc } from "../html.mjs";
function schema(p) {
  const url = origin + p.url;
  const about = {
    "@type":
      p === course ? "Course" : isCourse(p) ? "LearningResource" : "WebPage",
    name: p.title,
    url,
    description: p.description,
  };
  const graph = [about];
  if (p.crumbs)
    graph.push({
      "@type": "BreadcrumbList",
      itemListElement: [...p.crumbs, p].map((l, i) => ({
        "@type": "ListItem",
        position: i + 1,
        name: l.title,
        item: origin + l.url,
      })),
    });
  if (p.url === "/")
    graph.push(
      { "@type": "WebSite", url, name: "Archie Carpenter" },
      {
        "@type": "Person",
        name: "Archie Carpenter",
        url,
        affiliation: {
          "@type": "Organization",
          name: "University of Klagenfurt",
        },
      },
    );
  if (p.name === "research")
    graph.push({
      "@type": "ScholarlyArticle",
      name: "Personalised Drug Recommender Systems based on Electronic Health Records: Reproducibility and External Validity",
      url: "https://doi.org/10.1145/3773078.3831844",
      author: ["Archie Carpenter", "Dietmar Jannach"].map((name) => ({
        "@type": "Person",
        name,
      })),
    });
  return JSON.stringify({
    "@context": "https://schema.org",
    "@graph": graph,
  }).replaceAll("<", "\\u003c");
}
export function head(p, html) {
  const app = p.name === "a-level revision";
  const title = esc(
    p.url === "/"
      ? "Archie Carpenter — " + p.title
      : [
          p.title,
          p.topic?.title === p.title ? "Lesson " + p.number : null,
          p.crumbs && p !== course ? "Deep Learning" : null,
          "Archie Carpenter",
        ]
          .filter(Boolean)
          .join(" — "),
  );
  const desc = esc(p.description),
    url = origin + p.url,
    image = origin + "/design_system/social/" + imageKey(p) + ".png";
  const tags = [
    `<title>${title}</title>`,
    `<meta name="description" content="${desc}">`,
    `<link rel="canonical" href="${url}">`,
    '<meta property="og:type" content="website">',
    `<meta property="og:url" content="${url}">`,
    '<meta name="twitter:card" content="summary_large_image">',
    ...Object.entries({ title, description: desc, image }).flatMap(
      ([key, value]) => [
        `<meta property="og:${key}" content="${value}">`,
        `<meta name="twitter:${key}" content="${value}">`,
      ],
    ),
    `<script type="application/ld+json">${schema(p)}</script>`,
    `<link rel="icon" href="${app ? "assets" : "/design_system/assets"}/favicon.svg">`,
  ];
  if (p.deck) return tags.join("\n");
  const css = (path) => tags.push(`<link rel="stylesheet" href="${path}.css">`);
  if (app) css("assets/colors_and_type");
  else {
    const fonts = ["jetbrains-mono-latin-wght-normal"];
    if (p.topic?.lessons.includes(p)) {
      fonts.push(
        "source-serif-4-latin-standard-italic",
        "source-serif-4-latin-standard-normal",
      );
    } else fonts.push("inter-latin-wght-normal");
    for (const font of fonts)
      tags.push(
        `<link rel="preload" href="/design_system/fonts/${font}.woff2" as="font" type="font/woff2" crossorigin>`,
      );
    if (html.includes("cdn.jsdelivr.net/npm/katex@"))
      tags.push('<link rel="preconnect" href="https://cdn.jsdelivr.net">');
    if (p.name !== "cv")
      tags.push(
        '<link rel="preload" href="/design_system/fonts/local.css" as="style">',
      );
    css(
      "/design_system/" + (p.name === "cv" ? "fonts/local" : "colors_and_type"),
    );
    if (p.name) css("/design_system/site-layout");
    css("/design_system/accessibility");
    if (isCourse(p)) {
      css(course.url + "styles/search");
      tags.push(`<script defer src="${course.url}search.js"></script>`);
      if (/<pre\b[^>]*>\s*<code\b/.test(html) && /topics\/0[123]/.test(p.url)) {
        tags.push(
          '<script defer src="https://cdnjs.cloudflare.com/ajax/libs/highlight.js/11.9.0/highlight.min.js"></script>',
          '<script defer src="/courses/deep-learning-aau/highlight.js"></script>',
        );
      }
    }
  }
  if (p.analytics)
    tags.push(
      `<script type="module" src="https://static.cloudflareinsights.com/beacon.min.js" data-cf-beacon='{"token":"f63b2ef074b74a5e8e78014b83a4071d"}'></script>`,
    );
  return tags.join("\n");
}
