// Theme before first paint, then copy buttons, tabs and the table of contents.
(() => {
  const root = document.documentElement;
  const read = () => { try { return localStorage.getItem("theme"); } catch { return null; } };
  if (read()) root.dataset.theme = read();
  document.addEventListener("click", async (e) => {
    const copy = e.target.closest(".copy");
    if (copy) {
      try { await navigator.clipboard.writeText(copy.parentElement.querySelector("code").textContent.trim()); copy.textContent = "Copied"; }
      catch { copy.textContent = "Press Ctrl+C"; }
      setTimeout(() => { copy.textContent = "Copy"; }, 1500);
    }
    if (e.target.closest("#theme")) {
      const dark = root.dataset.theme !== "light";
      root.dataset.theme = dark ? "light" : "dark";
      try { localStorage.setItem("theme", root.dataset.theme); } catch {}
    }
    const tab = e.target.closest("[role=tab]");
    if (tab) pick(tab);
  });
  const pick = (tab) => {
    for (const t of tab.parentElement.children) {
      const on = t === tab;
      t.setAttribute("aria-selected", on);
      t.tabIndex = on ? 0 : -1;
      document.getElementById(t.getAttribute("aria-controls")).hidden = !on;
    }
  };
  document.addEventListener("keydown", (e) => {
    if (!e.target.matches("[role=tab]") || !["ArrowLeft", "ArrowRight"].includes(e.key)) return;
    const all = [...e.target.parentElement.children];
    const next = all.at((all.indexOf(e.target) + (e.key === "ArrowRight" ? 1 : -1)) % all.length);
    next.focus(); pick(next);
  });
  // The chat on the home page: what one side sends shows on both, the other a moment later.
  document.addEventListener("submit", (e) => {
    const peer = e.target.closest(".peer");
    if (!peer) return;
    e.preventDefault();
    const field = peer.querySelector("input"), text = field.value.trim();
    field.value = "";
    if (!text) return;
    for (const side of peer.parentElement.children) setTimeout(() => {
      const li = document.createElement("li"), who = document.createElement("b"), list = side.querySelector("ul");
      who.textContent = peer.querySelector("p").textContent;
      li.append(who, " " + text);
      li.className = "new";
      list.append(li);
      while (list.children.length > 4) list.firstChild.remove();
    }, side === peer ? 0 : 200);
  }, true);
  // The sculpted leaf of the home page, also when someone comes back to it without a reload.
  const sculpt = () => {
    const plant = document.querySelector(".plant:not([data-live])");
    if (!plant || navigator.connection?.saveData) return;
    plant.dataset.live = "";
    import("/leaf.js").then((m) => m.default(plant)).catch((err) => console.warn("The flat leaf stays:", err));
  };
  new MutationObserver(sculpt).observe(root, { childList: true, subtree: true });
  // Search: reads the Markdown of every guide once, when someone starts to look.
  let pages = null;
  const read1 = async (a) => {
    const text = await (await fetch(a.getAttribute("href").replace(/\/$/, "") + ".md")).text();
    return text.split(/^(?=## )/m).map((part, i) => {
      const title = part.slice(0, part.indexOf("\n")).replace(/^#+ /, "").replaceAll("`", "");
      const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
      return { guide: a.textContent, title, href: a.getAttribute("href") + (i ? "#" + slug : ""), text: part.toLowerCase() };
    });
  };
  const load = (box) => pages ||= Promise.all([...box.parentElement.querySelectorAll(":scope > a")].map(read1)).then((all) => all.flat());
  document.addEventListener("focusin", (e) => { const box = e.target.closest(".find"); if (box) load(box); });
  document.addEventListener("input", async (e) => {
    const box = e.target.closest(".find");
    if (!box) return;
    const words = e.target.value.toLowerCase().split(/\s+/).filter(Boolean), list = box.querySelector("ul");
    if (!words.length) { list.replaceChildren(); return; }
    const score = (p) => words.reduce((n, w) => n + (p.title.toLowerCase().includes(w) ? 20 : 0) + Math.min(p.text.split(w).length - 1, 9), 0);
    const hits = (await load(box)).filter((p) => words.every((w) => p.text.includes(w))).sort((a, b) => score(b) - score(a)).slice(0, 8);
    if (e.target.value.toLowerCase().split(/\s+/).filter(Boolean).join() !== words.join()) return; // typed on
    list.replaceChildren(...(hits.length ? hits.map((p) => {
      const li = document.createElement("li"), a = document.createElement("a"), small = document.createElement("small");
      a.href = p.href; a.setAttribute("data-vein-link", ""); a.textContent = p.title;
      if (p.title !== p.guide) { small.textContent = p.guide; a.append(small); }
      li.append(a);
      return li;
    }) : [Object.assign(document.createElement("li"), { textContent: "Nothing found" })]));
  });
  const clear = (box) => { box.querySelector("input").value = ""; box.querySelector("ul").replaceChildren(); };
  document.addEventListener("click", (e) => { const box = e.target.closest(".find"); if (box && e.target.closest("a")) setTimeout(() => clear(box)); });
  document.addEventListener("keydown", (e) => {
    const box = e.target.closest(".find");
    if (box && e.key === "Escape") clear(box);
    if (box && e.key === "Enter") box.querySelector("ul a")?.click();
    if (e.key === "/" && !e.target.closest("input, textarea")) { const field = document.querySelector(".side .find input"); if (field?.offsetParent) { e.preventDefault(); field.focus(); } }
  });
  let due = false;
  const spy = () => {
    due = false;
    let now = null;
    for (const h of document.querySelectorAll(".prose h2")) if (h.getBoundingClientRect().top < 140) now = h.id;
    for (const a of document.querySelectorAll(".toc a")) a.toggleAttribute("data-now", a.hash === "#" + now);
  };
  addEventListener("scroll", () => { if (!due) { due = true; requestAnimationFrame(spy); } }, { passive: true });
})();
