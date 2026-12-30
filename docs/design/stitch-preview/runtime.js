// Runs inside every previewed screen. The screen's own scripts win; this only answers
// buttons and links the export left without any behaviour.
(function () {
  const wired = new WeakSet();
  const add = EventTarget.prototype.addEventListener;
  EventTarget.prototype.addEventListener = function (type, ...rest) {
    if (type === "click" && this instanceof Element) wired.add(this);
    return add.call(this, type, ...rest);
  };

  const text = (el) => {
    const c = el.cloneNode(true);
    c.querySelectorAll(".material-symbols-outlined").forEach((i) => i.remove());
    return c.textContent.replace(/\s+/g, " ").trim();
  };

  let timer;
  function toast(msg) {
    let t = document.getElementById("pv-toast");
    if (!t) {
      t = document.createElement("div");
      t.id = "pv-toast";
      t.setAttribute("role", "status");
      t.style.cssText = "position:fixed;left:50%;bottom:20px;transform:translateX(-50%);z-index:9999;max-width:calc(100% - 32px);padding:10px 16px;border-radius:12px;background:#2E3130;color:#EFF1EF;font:500 14px/20px 'DM Sans','Noto Sans Devanagari',sans-serif";
      document.body.append(t);
    }
    t.textContent = msg;
    t.hidden = false;
    clearTimeout(timer);
    timer = setTimeout(() => (t.hidden = true), 2600);
  }

  // Choice rows (tabs, chips, segmented buttons): the picked one takes the active look.
  const ACTION = /^(remind|paid|save|send|dismiss|cancel|previous|next|tick|untick|open|skip|stop|back|print|share|freeze|add|settle|export|import|copy|record|delete|remove|clear|suggest|message|log|menu|close|tune|sort|\+|−|×)/i;
  const has = (b, c) => b.classList.contains(c);
  const isActive = (b) => ["aria-selected", "aria-pressed"].some((a) => b.getAttribute(a) === "true") || has(b, "bg-light-primary") || has(b, "border-light-primary") || (has(b, "bg-light-surface-container-lowest") && !has(b, "border"));
  function choose(btn) {
    const row = [...btn.parentElement.children].filter((b) => b.tagName === "BUTTON");
    if (row.length < 2) return false;
    const label = text(btn);
    const tab = btn.hasAttribute("aria-selected") || btn.hasAttribute("aria-pressed");
    if (!tab && row.some((b) => ACTION.test(text(b)))) return false;
    const on = row.filter(isActive);
    if (on.length > 1) return false;
    let active = on[0];
    if (active === btn) return true;
    if (active) {
      const cls = active.className;
      active.className = btn.className;
      btn.className = cls;
      for (const a of ["aria-selected", "aria-pressed"]) if (active.hasAttribute(a) || btn.hasAttribute(a)) { active.setAttribute(a, "false"); btn.setAttribute(a, "true"); }
    } else {
      const model = [...document.querySelectorAll("button")].find((b) => !row.includes(b) && has(b, "bg-light-primary") && /^(coming|येणार)/i.test(text(b)));
      if (!model) return false;
      btn.className = model.className;
    }
    // Coming / Can't come: the questions below only matter for "Coming".
    if (row.some((b) => /can.t come|येऊ शकणार नाही/i.test(text(b)))) {
      const no = /can.t come|येऊ शकणार नाही/i.test(label);
      const tick = (b) => b.querySelector(".material-symbols-outlined");
      if (active && tick(active)) btn.prepend(tick(active));
      for (let n = btn.parentElement.nextElementSibling; n; n = n.nextElementSibling) if (n.querySelector("button")) n.hidden = no;
    }
    // Rows that carry the same group name as the chip.
    const g = btn.getAttribute("data-group");
    if (g) document.querySelectorAll("[data-group]:not(button)").forEach((r) => (r.hidden = !(g === "all" || r.getAttribute("data-group") === g)));
    return true;
  }

  function step(btn) {
    const t = text(btn);
    const d = t === "+" ? 1 : /^[−–-]$/.test(t) ? -1 : 0;
    const val = d && [...btn.parentElement.children].find((e) => /^\d+$/.test(e.textContent.trim()));
    if (!val) return false;
    const next = Math.max(0, Number(val.textContent) + d);
    const card = btn.closest("article") || document;
    const veg = card.querySelector("#wed-veg-count");
    if (veg) {
      // Wedding reply: non-veg never passes the headcount, and veg is the rest.
      const non = card.querySelector("#wed-nonveg");
      const all = card.querySelector(".stepper-val");
      if (val === non && next > Number(all.textContent)) return true;
      val.textContent = next;
      if (Number(non.textContent) > Number(all.textContent)) non.textContent = all.textContent;
      veg.textContent = veg.textContent.replace(/\d+/, Number(all.textContent) - Number(non.textContent));
    } else val.textContent = next;
    return true;
  }

  function tickAll(btn) {
    const m = /^(untick|tick) all/i.exec(text(btn));
    if (!m) return false;
    const area = btn.closest("section, [id*=panel], main") || document;
    const boxes = area.querySelectorAll("input[type=checkbox]");
    boxes.forEach((b) => (b.checked = m[1].toLowerCase() === "tick"));
    return boxes.length > 0;
  }

  add.call(document, "click", (e) => {
    const a = e.target.closest("a[href]");
    if (a) {
      const href = a.getAttribute("href");
      if (href.startsWith("#")) {
        const to = href.length > 1 && document.getElementById(href.slice(1));
        if (!to) { e.preventDefault(); if (!wired.has(a)) toast(`"${text(a)}" has no screen in the Stitch package`); }
      } else if (/^https?:/.test(href)) { e.preventDefault(); toast("Links to other sites are off in the preview"); }
      return;
    }
    const b = e.target.closest("button");
    if (!b) return;
    if (b.type === "submit") e.preventDefault();
    for (let n = e.target; n && n !== b.parentElement; n = n.parentElement) if (wired.has(n)) return;
    if (/^remove /i.test(b.getAttribute("aria-label") || "") && text(b) === "×") return void b.parentElement.remove();
    if (step(b) || tickAll(b) || choose(b)) return;
    toast(`"${text(b) || b.getAttribute("aria-label") || "This button"}": design only, nothing happens here`);
  });
  add.call(document, "submit", (e) => e.preventDefault());
  add.call(document, "keydown", (e) => {
    if (e.key === "Escape") document.querySelectorAll("[role=dialog], #mobile-nav-drawer").forEach((d) => (d.hidden = true));
  });

  // Two guest screens flip one button's label instead of moving the highlight, which ends up as
  // "English | English". Keep both labels and move the highlight.
  function fixSwitch(tog) {
    const en = tog && tog.previousElementSibling;
    if (!en || en.tagName !== "BUTTON") return;
    let mr = false, pass = false;
    const label = tog.querySelector("[id$=label]") || tog;
    const flip = () => { [en.className, tog.className] = [tog.className, en.className]; label.textContent = "मराठी"; mr = !mr; };
    wired.add(en);
    add.call(tog, "click", (e) => { if (mr && !pass) e.stopImmediatePropagation(); }, true);
    add.call(tog, "click", () => flip());
    add.call(en, "click", () => { if (mr) { pass = true; tog.click(); pass = false; } });
  }

  // Just after the screen's own scripts have attached, without waiting for fonts and pictures.
  add.call(document, "DOMContentLoaded", () => setTimeout(fixSwitches));
  let fixed = false;
  function fixSwitches() {
    if (fixed) return;
    fixed = true;
    document.querySelectorAll("#btn-lang-toggle, #btn-rsvp-lang").forEach(fixSwitch);
  }

  add.call(window, "load", () => {
    fixSwitches(); // a fast page can finish loading before the timer above
    const q = new URLSearchParams(location.search);
    for (const s of (q.get("do") || "").split("|").filter(Boolean)) {
      const el = document.querySelector(s);
      if (el) el.click(); else console.error("preview state not found: " + s);
    }
    parent.postMessage({ pangatPreview: decodeURIComponent(location.pathname.split("/").pop()).replace(/\.html$/, "") }, "*");
  });
})();
