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
      const dark = root.dataset.theme ? root.dataset.theme === "dark" : matchMedia("(prefers-color-scheme: dark)").matches;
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
    const next = e.target.nextElementSibling || e.target.previousElementSibling;
    next.focus(); pick(next);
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
