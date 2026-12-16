(() => {
  const dialog = document.querySelector("#course-search");
  const open = document.querySelector(".search-open");
  if (!dialog?.showModal || !open) return;
  const input = dialog.querySelector("input"),
    status = dialog.querySelector("[role=status]"),
    list = dialog.querySelector("ol");
  const url = new URL("search-index.json", document.currentScript.src);
  let pages, loading;
  const normal = (s) => s.toLowerCase().replace(/[-–—]/g, " ");
  function populate() {
    if (!pages) return;
    const q = normal(input.value.trim());
    list.replaceChildren();
    if (!q) {
      status.textContent = "Search notes, exercises and answers.";
      return;
    }
    const words = q.split(/\s+/);
    const results = [];
    for (const page of pages) {
      let best;
      const title = normal(page.title);
      for (const [heading, id, text] of page.sections) {
        const h = normal(heading),
          body = normal(text);
        const scores = words.map((w) =>
          title.includes(w) ? 8 : h.includes(w) ? 5 : body.includes(w) ? 1 : 0,
        );
        if (scores.includes(0)) continue;
        const score =
          scores.reduce((a, b) => a + b, 0) +
          (title.includes(q) ? 10 : 0) +
          (h.includes(q) ? 4 : 0);
        if (!best || score > best.score) best = { page, score, heading, id };
      }
      if (best) results.push(best);
    }
    results.sort((a, b) => b.score - a.score);
    status.textContent = results.length
      ? results.length + (results.length === 1 ? " page" : " pages")
      : "No results. Try a shorter term.";
    for (const { page, heading, id } of results) {
      const li = document.createElement("li"),
        a = document.createElement("a"),
        caption = document.createElement("small");
      a.href =
        page.url +
        (id ? (page.deck ? "#/" : "#") + encodeURIComponent(id) : "");
      a.textContent = page.title;
      caption.textContent = page.topic + (heading ? " › " + heading : "");
      a.append(caption);
      li.append(a);
      list.append(li);
    }
  }
  async function load() {
    status.textContent = "Loading search…";
    try {
      const response = await fetch(url);
      if (!response.ok) throw Error(response.status);
      pages = await response.json();
      populate();
    } catch {
      status.textContent =
        "Search could not load. Reopen to retry or use the syllabus.";
    } finally {
      loading = false;
    }
  }
  open.hidden = false;
  open.addEventListener("click", () => {
    dialog.showModal();
    input.focus();
    input.select();
    if (!pages && !loading) {
      loading = true;
      load();
    }
  });
  input.addEventListener("input", populate);
  list.addEventListener("click", (e) => {
    if (e.target.closest("a")) dialog.close();
  });
  dialog.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      e.preventDefault();
      dialog.close();
      return;
    }
    if (e.target !== input && !e.target.closest("a")) return;
    if (e.key === "Enter" && e.target === input) {
      list.querySelector("a")?.click();
      return;
    }
    if (!["ArrowDown", "ArrowUp"].includes(e.key)) return;
    e.preventDefault();
    const items = [input, ...list.querySelectorAll("a")];
    items[
      (items.indexOf(e.target) +
        (e.key === "ArrowDown" ? 1 : -1) +
        items.length) %
        items.length
    ].focus();
  });
})();
