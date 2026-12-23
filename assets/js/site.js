/* ==========================================================================
   Zefwih — Site interactions (no dependencies)
   ========================================================================== */
(() => {
  "use strict";

  const doc = document.documentElement;
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => Array.from(el.querySelectorAll(s));
  const layoutTop = (el) => { let y = 0; for (let n = el; n; n = n.offsetParent) y += n.offsetTop; return y; };
  // Page position of an element as laid out. Sections in <main> stick in place while the next one
  // slides over them, and the browser then reports where they are stuck, so add up the flow instead.
  const collapse = (a, b) => (a >= 0 && b >= 0 ? Math.max(a, b) : a <= 0 && b <= 0 ? Math.min(a, b) : a + b);
  const staticTop = (el) => {
    const main = el.closest ? el.closest("main") : null;
    if (!main || el === main) return layoutTop(el);
    let sec = el;
    while (sec.parentElement !== main) sec = sec.parentElement;
    let y = layoutTop(main), prevMb = 0, first = true;
    for (const c of main.children) {
      const cs = getComputedStyle(c);
      if (cs.display === "none" || cs.position === "absolute" || cs.position === "fixed") continue;
      const mt = parseFloat(cs.marginTop) || 0;
      y += first ? 0 : collapse(prevMb, mt);
      first = false;
      if (c === sec) break;
      y += c.offsetHeight;
      prevMb = parseFloat(cs.marginBottom) || 0;
    }
    return y + layoutTop(el) - layoutTop(sec);
  };

  doc.classList.remove("no-js");
  doc.classList.add("js");

  /* ---------------------------------------------------------------------- */
  /* Header: pinned, solid once scrolled; active links                      */
  /* ---------------------------------------------------------------------- */
  const header = $(".site-header");
  if (header) {
    let ticking = false;
    // The header stays pinned: logo, menu and Contact are always within reach.
    // Its glass bar (and the in-page menu's) turns light while a white section is beneath it.
    const layers = $$("main > :not(.subnav), body > footer");
    const subnav = $(".subnav");
    const lightAt = (y) => {
      let light = false; // the last layer covering y is the one on top
      for (const el of layers) {
        const r = el.getBoundingClientRect();
        if (r.top <= y && r.bottom > y) light = el.classList.contains("sheet--light");
      }
      return light;
    };
    const update = () => {
      header.classList.toggle("is-scrolled", window.scrollY > 12);
      header.classList.toggle("on-light", lightAt(header.offsetHeight / 2));
      if (subnav) {
        const r = subnav.getBoundingClientRect();
        subnav.classList.toggle("on-light", lightAt(r.top + r.height / 2));
      }
      ticking = false;
    };
    const queue = () => {
      if (!ticking) { requestAnimationFrame(update); ticking = true; }
    };
    window.addEventListener("scroll", queue, { passive: true });
    window.addEventListener("resize", queue);
    window.addEventListener("load", queue);
    update();

    // Active navigation state
    const path = location.pathname.replace(/index\.html$/, "");
    $$("[data-nav]").forEach((a) => {
      const key = a.getAttribute("data-nav");
      if (key && (path === key || (key !== "/" && path.startsWith(key)))) {
        a.classList.add("is-active");
      }
    });
    $$(".site-header a[href], .mobile-menu a[href], .site-footer a[href]").forEach((a) => {
      const href = a.getAttribute("href");
      if (href && !href.startsWith("http") && !href.includes("#") && href === path) {
        a.setAttribute("aria-current", "page");
      }
    });
    // mobile menu: mark the section you are in (e.g. Workshops on a workshop page)
    $$(".mm-link").forEach((a) => {
      const href = a.getAttribute("href");
      if (href && href !== "/" && href.endsWith("/") && path.startsWith(href)) a.classList.add("is-active");
    });
  }

  /* Dropdowns ------------------------------------------------------------ */
  const navItems = $$(".nav-item[data-dropdown]");
  const closeAll = (except) => navItems.forEach((item) => {
    if (item !== except) {
      item.classList.remove("is-open");
      const t = $(".nav-link", item);
      if (t) t.setAttribute("aria-expanded", "false");
    }
  });
  navItems.forEach((item) => {
    const trigger = $(".nav-link", item);
    // Click (or Enter/Space) opens and closes; no hover opening, which fought with the click toggle.
    const open = () => { closeAll(item); item.classList.add("is-open"); trigger.setAttribute("aria-expanded", "true"); };
    const close = () => { item.classList.remove("is-open"); trigger.setAttribute("aria-expanded", "false"); };
    trigger.addEventListener("click", (e) => {
      e.preventDefault();
      item.classList.contains("is-open") ? close() : open();
    });
    item.addEventListener("focusout", (e) => {
      if (!item.contains(e.relatedTarget)) close();
    });
  });
  document.addEventListener("click", (e) => {
    if (!e.target.closest(".nav-item[data-dropdown]")) closeAll();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      const openItem = $(".nav-item.is-open");
      closeAll();
      if (openItem) $(".nav-link", openItem).focus();
      if (document.body.classList.contains("menu-open")) toggleMenu(false);
    }
  });

  /* Mobile menu ---------------------------------------------------------- */
  const menuBtn = $(".nav-toggle");
  const mobileMenu = $(".mobile-menu");
  function toggleMenu(force) {
    const open = typeof force === "boolean" ? force : !document.body.classList.contains("menu-open");
    document.body.classList.toggle("menu-open", open);
    if (menuBtn) menuBtn.setAttribute("aria-expanded", String(open));
    if (mobileMenu) {
      mobileMenu.toggleAttribute("inert", !open);
      mobileMenu.setAttribute("aria-hidden", String(!open));
    }
  }
  if (menuBtn && mobileMenu) {
    mobileMenu.setAttribute("inert", "");
    menuBtn.addEventListener("click", () => toggleMenu());
    $$("a", mobileMenu).forEach((a) => a.addEventListener("click", () => toggleMenu(false)));
    window.addEventListener("resize", () => { if (window.innerWidth > 1080) toggleMenu(false); });
  }

  /* ---------------------------------------------------------------------- */
  /* Reveal on scroll                                                       */
  /* ---------------------------------------------------------------------- */
  // Motion is kept for a few signature moments, as on palantir.com: headings
  // rise word by word from a mask, full-bleed photos open like a curtain, list
  // rows draw their rule. Body copy, cards and in-content media stay still.
  const splitWords = (el) => {
    if (el.dataset.split) return;
    el.dataset.split = "1";
    const walk = (node) => {
      [...node.childNodes].forEach((n) => {
        if (n.nodeType === 3) {
          const frag = document.createDocumentFragment();
          n.textContent.split(/(\s+)/).forEach((part) => {
            if (!part) return;
            if (/^\s+$/.test(part)) { frag.appendChild(document.createTextNode(part)); return; }
            const o = document.createElement("span"); o.className = "wm";
            const i = document.createElement("span"); i.className = "wm-i"; i.textContent = part;
            o.appendChild(i); frag.appendChild(o);
          });
          n.replaceWith(frag);
        } else if (n.nodeType === 1 && !n.classList.contains("wm")) walk(n);
      });
    };
    walk(el);
    $$(".wm-i", el).forEach((w, k) => w.style.setProperty("--w", k));
  };
  $$(".reveal").forEach((el) => {
    if (el.dataset.reveal) return;
    if (el.matches(".title-row, .section-head")) el.dataset.reveal = "title";
    else if (el.matches(".bleed")) el.dataset.reveal = "curtain";
    else if (el.matches(".story-bleed")) el.dataset.reveal = "story";
    else if (el.matches(".row, .aw-row")) el.dataset.reveal = "rule";
    else el.classList.remove("reveal");
  });
  $$('[data-reveal="title"] > h1, [data-reveal="title"] > h2, [data-reveal="words"], .hero-in .title-row > h1').forEach(splitWords);
  const revealEls = $$(".reveal");
  if ("IntersectionObserver" in window && !reduceMotion) {
    const io = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add("is-in");
          io.unobserve(entry.target);
        }
      });
    }, { rootMargin: "0px 0px -8% 0px", threshold: 0.08 });
    // Curtain media starts fully clipped, which the observer counts as invisible:
    // open those by scroll position instead.
    const byPosition = (el) => el.dataset.reveal === "curtain" || el.dataset.reveal === "story";
    let curtains = revealEls.filter(byPosition);
    revealEls.filter((el) => !byPosition(el)).forEach((el) => io.observe(el));
    const openCurtains = () => {
      curtains = curtains.filter((el) => {
        const r = el.getBoundingClientRect();
        if (r.top < window.innerHeight && r.bottom > 0) { el.classList.add("is-in"); return false; }
        return true;
      });
      if (!curtains.length) window.removeEventListener("scroll", onCurtainScroll);
    };
    let curtainQueued = false;
    const onCurtainScroll = () => { if (!curtainQueued) { curtainQueued = true; requestAnimationFrame(() => { curtainQueued = false; openCurtains(); }); } };
    if (curtains.length) { window.addEventListener("scroll", onCurtainScroll, { passive: true }); openCurtains(); }
  } else {
    revealEls.forEach((el) => el.classList.add("is-in"));
  }
  // Stagger children
  $$("[data-stagger]").forEach((wrap) => {
    Array.from(wrap.children).forEach((child, i) => child.style.setProperty("--i", i));
  });

  /* ---------------------------------------------------------------------- */
  /* (No cursor spotlights or magnetic buttons: surfaces stay flat.)       */
  /* ---------------------------------------------------------------------- */

  /* Word rotator (slide up) ---------------------------------------------- */
  $$(".word-rotator").forEach((rot) => {
    const items = Array.from(rot.children);
    if (items.length < 2) return;
    let i = 0;
    items[0].classList.add("is-active");
    if (reduceMotion) return;
    setInterval(() => {
      const cur = items[i];
      i = (i + 1) % items.length;
      const next = items[i];
      cur.classList.remove("is-active");
      cur.classList.add("is-leaving");
      next.classList.remove("is-leaving");
      next.classList.add("is-active");
      setTimeout(() => cur.classList.remove("is-leaving"), 900);
    }, 2600);
  });

  /* ---------------------------------------------------------------------- */
  /* Scroll-scrubbed text                                                   */
  /* ---------------------------------------------------------------------- */
  const scrubs = $$(".scrub");
  if (scrubs.length && !reduceMotion) {
    scrubs.forEach((el) => {
      const words = el.textContent.trim().split(/\s+/);
      el.innerHTML = words.map((w) => `<span class="w">${w}</span> `).join("");
    });
    const run = () => {
      const vh = window.innerHeight;
      scrubs.forEach((el) => {
        const r = el.getBoundingClientRect();
        if (r.bottom < 0 || r.top > vh) return;
        const p = Math.min(1, Math.max(0, (vh * 0.82 - r.top) / (r.height + vh * 0.3)));
        const ws = el.children;
        const lit = p * ws.length * 1.15;
        for (let i = 0; i < ws.length; i++) {
          ws[i].style.opacity = Math.min(1, Math.max(0.16, lit - i)).toFixed(3);
        }
      });
    };
    let raf = 0;
    window.addEventListener("scroll", () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(run); }, { passive: true });
    run();
  }

  /* Parallax images ------------------------------------------------------- */
  const parallax = $$("[data-parallax]");
  // Browsers with scroll-driven animations move these on the compositor (see .px-frame in the CSS):
  // the script only hands over each image's travel once.
  const scrollTimelines = !!(window.CSS && CSS.supports && CSS.supports("animation-timeline: view()"));
  if (parallax.length && !reduceMotion && scrollTimelines) {
    parallax.forEach((img) => {
      img.style.setProperty("--px", (parseFloat(img.getAttribute("data-parallax")) || 40) * 0.8 + "px");
      img.parentElement.classList.add("px-frame");
    });
  } else if (parallax.length && !reduceMotion) {
    const run = () => {
      const vh = window.innerHeight;
      // read every position first, then write: interleaving forces a layout per image
      const rects = parallax.map((img) => img.parentElement.getBoundingClientRect());
      parallax.forEach((img, i) => {
        const r = rects[i];
        if (r.bottom < 0 || r.top > vh) return;
        const p = (r.top + r.height / 2 - vh / 2) / vh;
        const amt = parseFloat(img.getAttribute("data-parallax")) || 40;
        img.style.transform = `translate3d(0, ${(-p * amt).toFixed(1)}px, 0) scale(1.1)`;
      });
    };
    let queued = false; // one update per frame, however many scroll events arrive
    window.addEventListener("scroll", () => { if (!queued) { queued = true; requestAnimationFrame(() => { queued = false; run(); }); } }, { passive: true });
    run();
  }

  /* ---------------------------------------------------------------------- */
  /* Count-up numbers                                                       */
  /* ---------------------------------------------------------------------- */
  const counters = $$("[data-count]");
  if (counters.length) {
    const animate = (el) => {
      const to = parseFloat(el.getAttribute("data-count"));
      const suffix = el.getAttribute("data-suffix") || "";
      if (reduceMotion) { el.textContent = to + suffix; return; }
      const dur = 1800;
      const start = performance.now();
      const step = (now) => {
        const t = Math.min(1, (now - start) / dur);
        const e = 1 - Math.pow(2, -10 * t);
        el.textContent = Math.round(to * e) + suffix;
        if (t < 1) requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    };
    const io = new IntersectionObserver((entries) => {
      entries.forEach((en) => { if (en.isIntersecting) { animate(en.target); io.unobserve(en.target); } });
    }, { threshold: 0.6 });
    counters.forEach((c) => io.observe(c));
  }

  /* ---------------------------------------------------------------------- */
  /* Marquee: duplicate track for seamless loop                             */
  /* ---------------------------------------------------------------------- */
  $$(".marquee").forEach((m) => {
    const track = $(".marquee-track", m);
    if (!track) return;
    const clone = track.cloneNode(true);
    clone.setAttribute("aria-hidden", "true");
    $$("a", clone).forEach((a) => { a.tabIndex = -1; });
    m.appendChild(clone);
  });

  /* ---------------------------------------------------------------------- */
  /* Video facade (privacy-friendly: loads YouTube only on click)           */
  /* ---------------------------------------------------------------------- */
  $$("[data-youtube]").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (btn.classList.contains("is-playing")) return;
      const id = btn.getAttribute("data-youtube");
      const title = btn.getAttribute("data-title") || "Video";
      const iframe = document.createElement("iframe");
      iframe.src = `https://www.youtube-nocookie.com/embed/${encodeURIComponent(id)}?autoplay=1&rel=0&modestbranding=1`;
      iframe.title = title;
      iframe.allow = "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share";
      iframe.allowFullscreen = true;
      iframe.referrerPolicy = "strict-origin-when-cross-origin";
      btn.classList.add("is-playing");
      btn.innerHTML = "";
      btn.appendChild(iframe);
    });
  });

  /* ---------------------------------------------------------------------- */
  /* Lightbox                                                               */
  /* ---------------------------------------------------------------------- */
  const lbTriggers = $$("[data-lightbox]");
  if (lbTriggers.length && "HTMLDialogElement" in window) {
    const dlg = document.createElement("dialog");
    dlg.className = "lightbox";
    dlg.innerHTML = '<img alt=""><button class="lightbox-close" type="button" aria-label="Close"><svg class="icon"><use href="/assets/icons/sprite.svg#i-close"/></svg></button>';
    document.body.appendChild(dlg);
    const img = $("img", dlg);
    lbTriggers.forEach((t) => {
      t.addEventListener("click", (e) => {
        e.preventDefault();
        const src = t.getAttribute("data-lightbox") || t.getAttribute("href") || $("img", t)?.src;
        img.src = src;
        img.alt = $("img", t)?.alt || "";
        dlg.showModal();
      });
    });
    dlg.addEventListener("click", (e) => { if (e.target === dlg || e.target.closest(".lightbox-close")) dlg.close(); });
  }

  /* ---------------------------------------------------------------------- */
  /* Pop-ups: [data-popup="id"] opens <dialog class="popup" id="id">        */
  /* ---------------------------------------------------------------------- */
  $$("[data-popup]").forEach((t) => {
    const dlg = document.getElementById(t.getAttribute("data-popup"));
    if (!dlg || typeof dlg.showModal !== "function") return;
    t.addEventListener("click", (e) => { e.preventDefault(); dlg.showModal(); });
  });
  $$("dialog.popup").forEach((dlg) => {
    // a click on the dimmed backdrop or the close button closes it; Esc works natively
    dlg.addEventListener("click", (e) => { if (e.target === dlg || e.target.closest(".popup-close")) dlg.close(); });
  });

  /* ---------------------------------------------------------------------- */
  /* Tabs                                                                   */
  /* ---------------------------------------------------------------------- */
  $$("[role=tablist]").forEach((list) => {
    const tabs = $$("[role=tab]", list);
    const select = (tab) => {
      tabs.forEach((t) => {
        const on = t === tab;
        t.setAttribute("aria-selected", String(on));
        t.tabIndex = on ? 0 : -1;
        const panel = document.getElementById(t.getAttribute("aria-controls"));
        if (panel) panel.hidden = !on;
      });
    };
    tabs.forEach((t, i) => {
      t.addEventListener("click", () => select(t));
      t.addEventListener("keydown", (e) => {
        if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
          const n = tabs[(i + (e.key === "ArrowRight" ? 1 : tabs.length - 1)) % tabs.length];
          select(n); n.focus();
        }
      });
    });
    const hash = location.hash.slice(1);
    const fromHash = tabs.find((t) => t.getAttribute("data-hash") === hash);
    if (fromHash) select(fromHash);
  });

  /* ---------------------------------------------------------------------- */
  /* Sub-navigation scrollspy                                               */
  /* ---------------------------------------------------------------------- */
  const subnav = $(".subnav");
  if (subnav) {
    // The active link follows the section whose top has passed 40% of the screen (by page position,
    // since sections are held in place on screen while the next one slides over them).
    const pairs = $$("a[href^='#']", subnav)
      .map((a) => [document.getElementById(a.getAttribute("href").slice(1)), a])
      .filter(([sec]) => sec);
    let tops = [], active = null, queued = false;
    const measure = () => { tops = pairs.map(([sec]) => staticTop(sec)); };
    const spy = () => {
      queued = false;
      const y = window.scrollY + window.innerHeight * 0.4;
      let cur = null;
      pairs.forEach(([, a], i) => { if (tops[i] <= y) cur = a; });
      if (cur === active) return;
      if (active) active.classList.remove("is-active");
      active = cur;
      if (cur) {
        cur.classList.add("is-active");
        const inner = cur.parentElement;
        inner.scrollTo({ left: cur.offsetLeft - inner.clientWidth / 2 + cur.clientWidth / 2, behavior: "smooth" });
      }
    };
    const remeasure = () => { measure(); spy(); };
    remeasure();
    window.addEventListener("scroll", () => { if (!queued) { queued = true; requestAnimationFrame(spy); } }, { passive: true });
    window.addEventListener("resize", remeasure);
    window.addEventListener("load", remeasure);
  }

  /* ---------------------------------------------------------------------- */
  /* In-page links scroll to where the section sits on the page            */
  /* ---------------------------------------------------------------------- */
  document.addEventListener("click", (e) => {
    const a = e.target.closest ? e.target.closest("a[href^='#']") : null;
    if (!a || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    if (document.body.classList.contains("menu-open")) return;
    const id = decodeURIComponent(a.getAttribute("href").slice(1));
    const el = id ? document.getElementById(id) : null;
    if (!el) return;
    e.preventDefault();
    const pad = parseFloat(getComputedStyle(doc).scrollPaddingTop) || 0;
    const still = reduceMotion || doc.classList.contains("a11y-still");
    let top = staticTop(el) - pad;
    // a stacked section stops once it is fully on screen; scrolling further only slides the next one over it
    const sec = el.closest("main > .sheet");
    if (sec && doc.classList.contains("stack") && !still) {
      top = Math.min(top, staticTop(sec) + sec.offsetHeight - window.innerHeight);
    }
    window.scrollTo({ top: Math.max(0, top), behavior: still ? "instant" : "smooth" });
    if (location.hash !== "#" + id) history.pushState(null, "", "#" + id);
    if (e.detail === 0) { // keyboard: move focus along, as the browser would
      if (!el.matches("a, button, input, select, textarea, [tabindex]")) el.setAttribute("tabindex", "-1");
      el.focus({ preventScroll: true });
    }
  });

  /* ---------------------------------------------------------------------- */
  /* Contact form                                                           */
  /* Set data-endpoint="https://formspree.io/f/xxxx" (or similar) on the    */
  /* form to POST submissions. Without an endpoint, the form opens the      */
  /* visitor's mail app with the message pre-filled.                        */
  /* ---------------------------------------------------------------------- */
  $$("form[data-contact]").forEach((form) => {
    const status = $(".form-status", form);
    const setStatus = (msg, err) => {
      if (!status) return;
      status.textContent = msg;
      status.classList.toggle("is-error", !!err);
    };
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (!form.reportValidity()) return;
      const data = Object.fromEntries(new FormData(form).entries());
      if (data.website) return; // honeypot
      const endpoint = form.getAttribute("data-endpoint");
      const to = form.getAttribute("data-mailto") || "contact@zefwih.com";
      const topic = form.getAttribute("data-topic") || "Website inquiry";
      if (endpoint) {
        const btn = $("button[type=submit]", form);
        btn && (btn.disabled = true);
        try {
          const res = await fetch(endpoint, {
            method: "POST",
            headers: { "Content-Type": "application/json", Accept: "application/json" },
            body: JSON.stringify({ ...data, topic }),
          });
          if (!res.ok) throw new Error(String(res.status));
          form.reset();
          setStatus("Thank you! Your message has been sent.");
        } catch (_) {
          setStatus(`Something went wrong. Please email us at ${to}.`, true);
        } finally {
          btn && (btn.disabled = false);
        }
        return;
      }
      const subject = `${topic} – ${data.name || ""}`.trim();
      const body = `${data.message || ""}\n\n—\n${data.name || ""}\n${data.email || ""}`;
      window.location.href = `mailto:${to}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
      setStatus(`Your email app should open now. If not, write to ${to}.`);
    });
  });

  /* Footer year ---------------------------------------------------------- */
  $$("[data-year]").forEach((el) => { el.textContent = new Date().getFullYear(); });

  /* ---------------------------------------------------------------------- */
  /* Shared drawing helpers                                                 */
  /* ---------------------------------------------------------------------- */
  const TAU = Math.PI * 2;
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const smooth = (t) => t * t * (3 - 2 * t);
  const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  const rgba = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;
  const mixc = (c, d, k) => [0, 1, 2].map((i) => Math.round(c[i] + (d[i] - c[i]) * k));
  const WHITE = [255, 255, 255];
  const PALETTES = {
    brand: { outer: [38, 150, 227], mid: [236, 243, 255], inner: [129, 172, 205], hi: [92, 200, 255], warn: [255, 196, 87], alert: [255, 107, 107], dust: [175, 215, 255], ink: [14, 16, 20] },
    games: { outer: [219, 105, 29], mid: [255, 199, 156], inner: [126, 83, 50], hi: [255, 199, 156], warn: [255, 226, 120], alert: [255, 107, 107], dust: [255, 205, 170], ink: [10, 7, 4] },
  };
  const MONO = "500 10px 'Geist Mono', ui-monospace, SFMono-Regular, Menlo, monospace";

  // Screen-space tag (crisp, never skewed by the 3D lens transform)
  function drawTag(ctx, DPR, x, y, text, col, alpha) {
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.globalAlpha = alpha;
    ctx.font = MONO;
    const w = ctx.measureText(text).width + 12;
    ctx.fillStyle = "rgba(14,16,20,0.82)";
    ctx.strokeStyle = rgba(col, 0.55);
    ctx.lineWidth = 1;
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(x, y - 9, w, 18, 5); else ctx.rect(x, y - 9, w, 18);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = rgba(col, 1);
    ctx.fillText(text, x + 6, y + 3.5);
  }

  /* ---------------------------------------------------------------------- */
  /* Use-case scenes: line art in a unit circle (y down), pointer-aware      */
  /* g: context already transformed to scene units, u: one screen pixel      */
  /* P: pointer in scene units or null, tag(x, y, text, color): labels       */
  /* ---------------------------------------------------------------------- */
  function brackets(g, x, y, hw, hh, col, u) {
    const l = Math.min(hw, hh) * 0.45;
    g.strokeStyle = col;
    g.lineWidth = 1.4 * u;
    g.beginPath();
    for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      const cx = x + sx * hw, cy = y + sy * hh;
      g.moveTo(cx - sx * l, cy); g.lineTo(cx, cy); g.lineTo(cx, cy - sy * l);
    }
    g.stroke();
  }
  function rrect(g, x, y, w, h, r) {
    g.beginPath();
    if (g.roundRect) g.roundRect(x, y, w, h, r); else g.rect(x, y, w, h);
  }
  function drawCar(g, x, y, w, h, stroke, fill, u, lights) {
    rrect(g, x - w / 2, y - h / 2, w, h, w * 0.32);
    g.fillStyle = fill; g.fill();
    g.strokeStyle = stroke; g.lineWidth = 1.4 * u; g.stroke();
    g.beginPath();
    g.moveTo(x - w * 0.34, y - h * 0.18); g.quadraticCurveTo(x, y - h * 0.27, x + w * 0.34, y - h * 0.18);
    g.moveTo(x - w * 0.34, y + h * 0.24); g.lineTo(x + w * 0.34, y + h * 0.24);
    g.lineWidth = 1 * u; g.stroke();
    if (lights) {
      for (const sx of [-1, 1]) {
        const gr = g.createRadialGradient(x + sx * w * 0.3, y + h / 2, 0, x + sx * w * 0.3, y + h / 2, w * 0.5);
        gr.addColorStop(0, "rgba(255,90,90,0.95)"); gr.addColorStop(1, "rgba(255,90,90,0)");
        g.fillStyle = gr; g.beginPath(); g.arc(x + sx * w * 0.3, y + h / 2, w * 0.5, 0, TAU); g.fill();
      }
    }
  }

  const Scenes = {
    // Cars assist drivers — top-down road, sensor cone, pointer = pedestrian
    mobility(g, t, P, u, pal, tag) {
      const { mid, hi, warn } = pal;
      g.fillStyle = rgba(mid, 0.035); g.fillRect(-0.62, -1.1, 1.24, 2.2);
      g.strokeStyle = rgba(mid, 0.38); g.lineWidth = 1.3 * u;
      g.beginPath(); g.moveTo(-0.62, -1.1); g.lineTo(-0.62, 1.1); g.moveTo(0.62, -1.1); g.lineTo(0.62, 1.1); g.stroke();
      const off = (t * 0.62) % 0.32;
      g.strokeStyle = rgba(mid, 0.24); g.lineWidth = 1.6 * u; g.beginPath();
      for (const x of [-0.207, 0.207]) for (let y = -1.3 + off; y < 1.1; y += 0.32) { g.moveTo(x, y); g.lineTo(x, y + 0.15); }
      g.stroke();

      const car = { x: 0, y: 0.43 }, fy = car.y - 0.17, spread = 0.46, len = 1.02;
      const inCone = (o) => {
        const dx = o.x - car.x, dy = o.y - fy;
        return dy < 0 && Math.hypot(dx, dy) < len && Math.abs(Math.atan2(dx, -dy)) < spread;
      };
      let ped = null;
      if (P && Math.hypot(P.x, P.y) < 0.95) ped = { x: P.x, y: P.y };
      else { const k = (t % 7.5) / 4.4; if (k < 1) ped = { x: lerp(0.8, -0.8, k), y: -0.36 + Math.sin(k * 18) * 0.008 }; }
      const hit = !!ped && inCone(ped);
      const cc = hit ? warn : hi;
      const cg = g.createRadialGradient(car.x, fy, 0, car.x, fy, len);
      cg.addColorStop(0, rgba(cc, 0.34)); cg.addColorStop(1, rgba(cc, 0));
      g.fillStyle = cg;
      g.beginPath(); g.moveTo(car.x, fy); g.arc(car.x, fy, len, -Math.PI / 2 - spread, -Math.PI / 2 + spread); g.closePath(); g.fill();
      const sw = Math.sin(t * 2.1) * spread;
      g.strokeStyle = rgba(cc, 0.6); g.lineWidth = 1 * u;
      g.beginPath(); g.moveTo(car.x, fy); g.lineTo(car.x + Math.sin(sw) * len, fy - Math.cos(sw) * len); g.stroke();

      const other = { x: -0.415, y: ((t * 0.17 + 0.5) % 2.4) - 1.3 };
      drawCar(g, other.x, other.y, 0.16, 0.28, rgba(mid, 0.55), rgba(mid, 0.05), u, false);
      if (inCone(other)) { brackets(g, other.x, other.y, 0.12, 0.18, rgba(hi, 0.95), u); tag(other.x - 0.12, other.y - 0.25, "CAR 0.98", hi); }
      drawCar(g, car.x, car.y, 0.19, 0.33, rgba(hi, 0.95), rgba(hi, 0.14), u, hit);
      if (ped) {
        const pc = hit ? warn : mid;
        g.fillStyle = rgba(pc, 0.95); g.beginPath(); g.arc(ped.x, ped.y, 0.03, 0, TAU); g.fill();
        g.strokeStyle = rgba(pc, 0.45); g.lineWidth = 1 * u;
        g.beginPath(); g.arc(ped.x, ped.y, 0.065 + 0.012 * Math.sin(t * 6), 0, TAU); g.stroke();
        if (hit) {
          brackets(g, ped.x, ped.y, 0.1, 0.1, rgba(warn, 1), u);
          tag(ped.x - 0.1, ped.y - 0.16, "PEDESTRIAN 0.96", warn);
          tag(car.x + 0.14, car.y + 0.1, "BRAKE ASSIST", warn);
        }
      }
    },

    // AI detects tumors — brain slice, scan sweep, pointer = probe
    health(g, t, P, u, pal, tag) {
      const { mid, hi, warn } = pal;
      const outline = (s, a1, p1, a2, p2) => {
        g.beginPath();
        for (let i = 0; i <= 120; i++) {
          const th = (i / 120) * TAU;
          const r = s * (1 + a1 * Math.sin(3 * th + p1) + a2 * Math.sin(7 * th + p2));
          const x = Math.cos(th) * r * 0.9, y = Math.sin(th) * r * 0.8 + 0.02;
          i ? g.lineTo(x, y) : g.moveTo(x, y);
        }
        g.closePath();
      };
      g.fillStyle = rgba(mid, 0.035); outline(0.74, 0.04, 0.4, 0.025, 1.3); g.fill();
      g.lineWidth = 1.3 * u; g.strokeStyle = rgba(mid, 0.5); g.stroke();
      g.lineWidth = 1 * u;
      for (const [s, a1, p1, a2, p2, al] of [[0.6, 0.07, 1.1, 0.05, 2.2, 0.24], [0.45, 0.09, 2.0, 0.06, 0.4, 0.18], [0.3, 0.11, 0.7, 0.07, 1.7, 0.13]]) {
        g.strokeStyle = rgba(mid, al); outline(s, a1, p1, a2, p2); g.stroke();
      }
      g.strokeStyle = rgba(mid, 0.16); g.beginPath();
      for (let i = 0; i <= 30; i++) { const y = -0.56 + i * 0.04, x = 0.025 * Math.sin(y * 9); i ? g.lineTo(x, y) : g.moveTo(x, y); }
      g.stroke();

      const L = { x: 0.27, y: -0.17, r: 0.07 };
      const lg = g.createRadialGradient(L.x, L.y, 0, L.x, L.y, L.r * 1.7);
      lg.addColorStop(0, rgba(warn, 0.55)); lg.addColorStop(1, rgba(warn, 0));
      g.fillStyle = lg; g.beginPath(); g.arc(L.x, L.y, L.r * 1.7, 0, TAU); g.fill();

      const cyc = (t % 4.4) / 4.4, scan = clamp(cyc / 0.78), sy = lerp(-0.92, 0.92, smooth(scan));
      if (scan < 1) {
        const band = g.createLinearGradient(0, sy - 0.4, 0, sy);
        band.addColorStop(0, rgba(hi, 0)); band.addColorStop(1, rgba(hi, 0.18));
        g.fillStyle = band; g.fillRect(-1, sy - 0.4, 2, 0.4);
        g.strokeStyle = rgba(hi, 0.95); g.lineWidth = 1.2 * u;
        g.beginPath(); g.moveTo(-1, sy); g.lineTo(1, sy); g.stroke();
      }
      let probe = false;
      if (P && Math.hypot(P.x, P.y) < 0.98) {
        const pr = 0.2;
        probe = Math.hypot(P.x - L.x, P.y - L.y) < pr + L.r * 0.5;
        const pg = g.createRadialGradient(P.x, P.y, 0, P.x, P.y, pr);
        pg.addColorStop(0, rgba(probe ? warn : hi, 0.24)); pg.addColorStop(1, rgba(probe ? warn : hi, 0));
        g.fillStyle = pg; g.beginPath(); g.arc(P.x, P.y, pr, 0, TAU); g.fill();
        g.strokeStyle = rgba(probe ? warn : hi, 0.85); g.lineWidth = 1 * u;
        g.beginPath(); g.arc(P.x, P.y, pr, 0, TAU);
        g.moveTo(P.x - pr - 0.05, P.y); g.lineTo(P.x - pr + 0.05, P.y); g.moveTo(P.x + pr - 0.05, P.y); g.lineTo(P.x + pr + 0.05, P.y);
        g.moveTo(P.x, P.y - pr - 0.05); g.lineTo(P.x, P.y - pr + 0.05); g.moveTo(P.x, P.y + pr - 0.05); g.lineTo(P.x, P.y + pr + 0.05);
        g.stroke();
      }
      if (probe || sy > L.y + L.r || scan >= 1) {
        const pr = 0.12 + 0.015 * Math.sin(t * 5);
        brackets(g, L.x, L.y, pr, pr, rgba(warn, 1), u);
        tag(L.x + 0.16, L.y - 0.05, "ANOMALY 94%", warn);
      }
    },

    // Robots assemble goods — side view pick & place, pointer = teleoperation
    robotics(g, t, P, u, pal, tag, st) {
      const { mid, hi } = pal;
      const beltY = 0.4, floor = 0.72, base = { x: 0.4, y: 0.66 }, L1 = 0.44, L2 = 0.38, B = 0.13;
      g.strokeStyle = rgba(mid, 0.2); g.lineWidth = 1 * u;
      g.beginPath(); g.moveTo(-1, floor); g.lineTo(1, floor); g.stroke();
      g.strokeStyle = rgba(mid, 0.45); g.lineWidth = 1.3 * u;
      g.beginPath(); g.moveTo(-1, beltY); g.lineTo(0.14, beltY); g.moveTo(-1, beltY + 0.07); g.lineTo(0.14, beltY + 0.07);
      g.moveTo(-0.6, beltY + 0.07); g.lineTo(-0.6, floor); g.moveTo(0.06, beltY + 0.07); g.lineTo(0.06, floor); g.stroke();
      g.lineWidth = 1 * u;
      for (let x = -0.92; x < 0.14; x += 0.17) {
        const a = t * 4;
        g.beginPath(); g.arc(x, beltY + 0.035, 0.026, 0, TAU);
        g.moveTo(x, beltY + 0.035); g.lineTo(x + Math.cos(a) * 0.026, beltY + 0.035 + Math.sin(a) * 0.026); g.stroke();
      }

      const T = 5.2, cyc = Math.floor(t / T), k = (t % T) / T;
      const slot = (n) => ({ x: 0.74, y: floor - B / 2 - (n % 3) * B });
      const pick = { x: 0.03, y: beltY - B / 2 }, above = (p) => ({ x: p.x, y: p.y - 0.24 });
      const place = slot(cyc);
      const way = [
        [0.0, above(slot(cyc - 1))], [0.3, above(pick)], [0.42, pick], [0.5, pick], [0.58, above(pick)],
        [0.78, above(place)], [0.86, place], [0.92, place], [1.0, above(place)],
      ];
      let tgt = way[0][1];
      for (let i = 1; i < way.length; i++) {
        if (k <= way[i][0]) {
          const [k0, a] = way[i - 1], [k1, b] = way[i];
          const e = easeInOut(clamp((k - k0) / (k1 - k0)));
          tgt = { x: lerp(a.x, b.x, e), y: lerp(a.y, b.y, e) };
          break;
        }
      }
      const manual = !!P && Math.hypot(P.x, P.y) < 0.95;
      if (manual) tgt = { x: P.x, y: P.y };
      st.x = st.x ?? tgt.x; st.y = st.y ?? tgt.y;
      const f = manual ? 0.16 : 0.5;
      st.x += (tgt.x - st.x) * f; st.y += (tgt.y - st.y) * f;

      // inverse kinematics, elbow kept high
      let dx = st.x - base.x, dy = st.y - base.y, d = Math.hypot(dx, dy);
      const maxR = L1 + L2 - 0.01, minR = Math.abs(L1 - L2) + 0.04;
      if (d > maxR) { dx *= maxR / d; dy *= maxR / d; d = maxR; }
      if (d < minR) { dx *= minR / (d || 1); dy *= minR / (d || 1); d = minR; }
      const a = Math.atan2(dy, dx), b = Math.acos(clamp((L1 * L1 + d * d - L2 * L2) / (2 * L1 * d), -1, 1));
      const e1 = a + b, e2 = a - b;
      let want = Math.sin(e1) < Math.sin(e2) ? e1 : e2;
      if (st.s1 === undefined) st.s1 = want;
      let diff = want - st.s1; diff = Math.atan2(Math.sin(diff), Math.cos(diff));
      st.s1 += diff * 0.22;
      const E = { x: base.x + Math.cos(st.s1) * L1, y: base.y + Math.sin(st.s1) * L1 };
      const wa = Math.atan2(base.y + dy - E.y, base.x + dx - E.x);
      const W = { x: E.x + Math.cos(wa) * L2, y: E.y + Math.sin(wa) * L2 };

      // parts: stack, belt part, carried part
      const box = (x, y, al) => { rrect(g, x - B / 2, y - B / 2, B, B, 0.015); g.fillStyle = rgba(mid, 0.08 * al); g.fill(); g.strokeStyle = rgba(mid, 0.7 * al); g.lineWidth = 1.2 * u; g.stroke(); g.beginPath(); g.moveTo(x - B / 2, y - B * 0.12); g.lineTo(x + B / 2, y - B * 0.12); g.lineWidth = 0.8 * u; g.stroke(); };
      const placed = cyc % 3;
      if (placed === 0 && k < 0.2) for (let n = 0; n < 3; n++) { const p = slot(n); box(p.x + k * 0.6, p.y, 1 - k / 0.2); }
      for (let n = 0; n < placed; n++) { const p = slot(n); box(p.x, p.y, 1); }
      const carried = !manual && k >= 0.5 && k < 0.9;
      if (!manual && k < 0.5) box(lerp(-1.05, pick.x, smooth(clamp(k / 0.42))), pick.y, 1);
      if (carried) box(W.x, W.y + B / 2 + 0.025, 1);
      if (!manual && k >= 0.9) box(place.x, place.y, 1);
      if (manual) box(pick.x, pick.y, 1);

      // arm
      g.lineCap = "round";
      g.strokeStyle = rgba(mid, 0.5); g.lineWidth = 1.2 * u;
      g.beginPath(); g.moveTo(base.x - 0.11, floor); g.lineTo(base.x - 0.06, base.y); g.lineTo(base.x + 0.06, base.y); g.lineTo(base.x + 0.11, floor); g.stroke();
      g.strokeStyle = rgba(mid, 0.9); g.lineWidth = 0.05;
      g.beginPath(); g.moveTo(base.x, base.y); g.lineTo(E.x, E.y); g.stroke();
      g.lineWidth = 0.036;
      g.beginPath(); g.moveTo(E.x, E.y); g.lineTo(W.x, W.y); g.stroke();
      g.lineCap = "butt";
      const grip = carried || (!manual && k >= 0.46 && k < 0.92) ? 0.035 : 0.06;
      g.strokeStyle = rgba(hi, 0.95); g.lineWidth = 1.6 * u;
      g.beginPath(); g.moveTo(W.x - grip, W.y + 0.01); g.lineTo(W.x - grip, W.y + 0.06); g.moveTo(W.x + grip, W.y + 0.01); g.lineTo(W.x + grip, W.y + 0.06);
      g.moveTo(W.x - grip, W.y + 0.01); g.lineTo(W.x + grip, W.y + 0.01); g.stroke();
      for (const J of [base, E, W]) {
        g.fillStyle = rgba(pal.ink, 1); g.beginPath(); g.arc(J.x, J.y, 0.042, 0, TAU); g.fill();
        g.strokeStyle = rgba(hi, 0.95); g.lineWidth = 1.4 * u; g.stroke();
        g.fillStyle = rgba(hi, 1); g.beginPath(); g.arc(J.x, J.y, 0.012, 0, TAU); g.fill();
      }
      if (manual) tag(W.x + 0.08, W.y - 0.1, "TELEOPERATION", hi);
      else if (k >= 0.86) tag(place.x - 0.36, place.y - 0.16, "QC PASS", hi);
      else if (carried) tag(W.x + 0.08, W.y - 0.1, `PART 0${(cyc % 9) + 1}`, hi);
    },

    // Logistics — top-down sorting hub, scan gate routes parcels to chutes, pointer = operator focus
    logistics(g, t, P, u, pal, tag, st) {
      const { mid, hi, warn } = pal;
      const lanes = [-0.42, 0, 0.42];
      g.strokeStyle = rgba(mid, 0.34); g.lineWidth = 1.2 * u; g.beginPath();
      g.moveTo(-1, -0.09); g.lineTo(-0.08, -0.09); g.moveTo(-1, 0.09); g.lineTo(-0.08, 0.09);
      for (const ly of lanes) { g.moveTo(0.22, ly - 0.07); g.lineTo(1, ly - 0.07); g.moveTo(0.22, ly + 0.07); g.lineTo(1, ly + 0.07); }
      g.stroke();
      g.strokeStyle = rgba(mid, 0.18); g.beginPath();
      for (const ly of lanes) { g.moveTo(-0.08, -0.09); g.quadraticCurveTo(0.08, ly * 0.5, 0.22, ly - 0.07); g.moveTo(-0.08, 0.09); g.quadraticCurveTo(0.08, ly * 0.5, 0.22, ly + 0.07); }
      g.stroke();
      // scan gate
      const gx = -0.36, pulse = 0.5 + 0.5 * Math.sin(t * 4);
      g.strokeStyle = rgba(hi, 0.85); g.lineWidth = 1.5 * u;
      g.beginPath(); g.moveTo(gx, -0.17); g.lineTo(gx, 0.17); g.stroke();
      const sg = g.createLinearGradient(gx, 0, gx + 0.12, 0);
      sg.addColorStop(0, rgba(hi, 0.22 + pulse * 0.1)); sg.addColorStop(1, rgba(hi, 0));
      g.fillStyle = sg; g.fillRect(gx, -0.09, 0.12, 0.18);
      // parcels
      const period = 1.15, speed = 0.42;
      const parcels = [];
      for (let i = 0; i < 6; i++) {
        const id = Math.floor(t / period) - i;
        const age = (t - (id * period)) ;
        const lane = ((id * 7) % 3 + 3) % 3;
        const sx = -1.08 + age * speed;
        let x = sx, y = 0;
        if (sx > -0.08) {
          const k = clamp((sx + 0.08) / 0.3);
          y = lerp(0, lanes[lane], smooth(k));
          x = sx;
        }
        if (x > 1.1) continue;
        parcels.push({ id, x, y, lane, scanned: sx > gx });
      }
      let focus = null;
      if (P && Math.hypot(P.x, P.y) < 0.98) {
        let best = 0.3;
        for (const p of parcels) { const d = Math.hypot(p.x - P.x, p.y - P.y); if (d < best) { best = d; focus = p; } }
      }
      for (const p of parcels) {
        const w = 0.11 + ((p.id * 13) % 3) * 0.015;
        rrect(g, p.x - w / 2, p.y - 0.05, w, 0.1, 0.012);
        g.fillStyle = rgba(p.scanned ? hi : mid, p.scanned ? 0.16 : 0.07); g.fill();
        g.strokeStyle = rgba(p === focus ? warn : p.scanned ? hi : mid, 0.85); g.lineWidth = 1.2 * u; g.stroke();
        g.beginPath(); g.moveTo(p.x - w * 0.25, p.y - 0.05); g.lineTo(p.x - w * 0.25, p.y + 0.05); g.lineWidth = 0.8 * u; g.stroke();
      }
      for (let i = 0; i < 3; i++) tag(0.6, lanes[i] - 0.13, `CHUTE ${"ABC"[i]}`, mid);
      if (focus) {
        brackets(g, focus.x, focus.y, 0.1, 0.08, rgba(warn, 1), u);
        tag(focus.x - 0.1, focus.y - 0.15, `PARCEL ${((focus.id * 2654435761) >>> 0).toString(16).slice(0, 4).toUpperCase()} → ${"ABC"[focus.lane]}`, warn);
      }
      // operator
      const op = { x: -0.5, y: 0.52 };
      g.fillStyle = rgba(mid, 0.9); g.beginPath(); g.arc(op.x, op.y, 0.035, 0, TAU); g.fill();
      g.strokeStyle = rgba(mid, 0.5); g.lineWidth = 1 * u; g.beginPath(); g.arc(op.x, op.y, 0.07, Math.PI * 1.1, Math.PI * 1.9); g.stroke();
      const tgt = focus || parcels.find((p) => !p.scanned) || parcels[0];
      if (tgt) {
        g.setLineDash([0.025, 0.02]); g.strokeStyle = rgba(focus ? warn : hi, 0.5);
        g.beginPath(); g.moveTo(op.x, op.y - 0.07); g.lineTo(tgt.x, tgt.y + 0.06); g.stroke(); g.setLineDash([]);
      }
      tag(op.x - 0.12, op.y + 0.15, "OPERATOR VIEW", hi);
    },
    // Security awareness — an inbox; the scan flags the spoofed mail, pointer = inspect
    security(g, t, P, u, pal, tag) {
      const { mid, hi, warn } = pal;
      rrect(g, -0.62, -0.62, 1.24, 1.22, 0.06);
      g.fillStyle = rgba(mid, 0.035); g.fill();
      g.strokeStyle = rgba(mid, 0.4); g.lineWidth = 1.2 * u; g.stroke();
      g.strokeStyle = rgba(mid, 0.22); g.beginPath(); g.moveTo(-0.62, -0.46); g.lineTo(0.62, -0.46); g.stroke();
      for (let i = 0; i < 3; i++) { g.fillStyle = rgba(mid, 0.35); g.beginPath(); g.arc(-0.52 + i * 0.06, -0.54, 0.014, 0, TAU); g.fill(); }
      const rows = [-0.3, -0.06, 0.18, 0.42], cyc = Math.floor(t / 4.6), bad = (cyc * 3 + 1) % 4;
      const scanY = lerp(-0.5, 0.62, smooth(clamp((t % 4.6) / 2.6)));
      let over = -1;
      if (P && Math.abs(P.x) < 0.62) rows.forEach((y, i) => { if (Math.abs(P.y - y) < 0.11) over = i; });
      rows.forEach((y, i) => {
        const flagged = i === bad && scanY > y;
        const col = flagged || (over === i && i === bad) ? warn : over === i ? hi : mid;
        if (over === i || flagged) { rrect(g, -0.58, y - 0.1, 1.16, 0.2, 0.04); g.fillStyle = rgba(col, 0.08); g.fill(); }
        g.strokeStyle = rgba(col, 0.75); g.lineWidth = 1.1 * u;
        g.beginPath(); g.arc(-0.46, y, 0.045, 0, TAU); g.stroke();
        g.lineWidth = 2.2 * u; g.lineCap = "round";
        g.strokeStyle = rgba(col, 0.7); g.beginPath(); g.moveTo(-0.36, y - 0.03); g.lineTo(-0.36 + 0.3 + ((i * 37) % 5) * 0.04, y - 0.03); g.stroke();
        g.strokeStyle = rgba(col, 0.3); g.beginPath(); g.moveTo(-0.36, y + 0.035); g.lineTo(0.34 - ((i * 23) % 4) * 0.06, y + 0.035); g.stroke();
        g.lineCap = "butt";
        if (flagged) { brackets(g, 0, y, 0.6, 0.11, rgba(warn, 1), u); }
      });
      g.strokeStyle = rgba(hi, 0.8); g.lineWidth = 1.2 * u;
      if (scanY < 0.62) { g.beginPath(); g.moveTo(-0.62, scanY); g.lineTo(0.62, scanY); g.stroke(); }
      if (over >= 0) tag(-0.2, rows[over] - 0.17, over === bad ? "SPOOFED SENDER" : "SENDER VERIFIED", over === bad ? warn : hi);
      else if (scanY > rows[bad]) tag(-0.2, rows[bad] - 0.17, "PHISHING 0.97", warn);
    },

    // AI in finance — a live series with an explained forecast band, pointer = crosshair
    finance(g, t, P, u, pal, tag) {
      const { mid, hi, warn } = pal;
      const f = (x) => 0.08 - 0.16 * Math.sin(2.6 * x + t * 0.5) - 0.07 * Math.sin(6.3 * x + t * 0.9) - 0.035 * Math.sin(13 * x + t * 1.7);
      g.strokeStyle = rgba(mid, 0.1); g.lineWidth = 1 * u; g.beginPath();
      for (let y = -0.45; y <= 0.5; y += 0.19) { g.moveTo(-0.9, y); g.lineTo(0.9, y); }
      g.stroke();
      const now = 0.22;
      // forecast band
      const slope = (f(now) - f(now - 0.05)) / 0.05;
      g.beginPath();
      for (let x = now; x <= 0.82; x += 0.02) { const d = x - now; g.lineTo(x, f(now) + slope * d * 0.5 - (0.05 + d * 0.32)); }
      for (let x = 0.82; x >= now; x -= 0.02) { const d = x - now; g.lineTo(x, f(now) + slope * d * 0.5 + (0.05 + d * 0.32)); }
      g.closePath(); g.fillStyle = rgba(hi, 0.12); g.fill();
      g.setLineDash([0.03, 0.025]); g.strokeStyle = rgba(hi, 0.7); g.lineWidth = 1.2 * u;
      g.beginPath(); g.moveTo(now, f(now)); g.lineTo(0.82, f(now) + slope * 0.6 * 0.5); g.stroke(); g.setLineDash([]);
      // history
      const grad = g.createLinearGradient(-0.85, 0, now, 0);
      grad.addColorStop(0, rgba(mid, 0)); grad.addColorStop(1, rgba(mid, 0.9));
      g.strokeStyle = grad; g.lineWidth = 1.6 * u; g.beginPath();
      for (let x = -0.85; x <= now + 0.001; x += 0.012) { const y = f(x); x > -0.85 ? g.lineTo(x, y) : g.moveTo(x, y); }
      g.stroke();
      g.fillStyle = rgba(hi, 1); g.beginPath(); g.arc(now, f(now), 0.022, 0, TAU); g.fill();
      g.strokeStyle = rgba(hi, 0.5); g.beginPath(); g.arc(now, f(now), 0.05 + 0.02 * Math.sin(t * 4), 0, TAU); g.stroke();
      if (P && P.x > -0.85 && P.x < 0.82) {
        const fut = P.x > now;
        const y = fut ? f(now) + slope * (P.x - now) * 0.5 : f(P.x);
        g.strokeStyle = rgba(fut ? hi : mid, 0.5); g.lineWidth = 1 * u;
        g.beginPath(); g.moveTo(P.x, -0.62); g.lineTo(P.x, 0.62); g.stroke();
        g.fillStyle = rgba(fut ? hi : warn, 1); g.beginPath(); g.arc(P.x, y, 0.02, 0, TAU); g.fill();
        tag(P.x + 0.05, y - 0.12, fut ? `RANGE ±${(2 + (P.x - now) * 9).toFixed(1)}%` : "WHY: TREND + VOLUME", fut ? hi : warn);
      } else tag(now + 0.06, f(now) - 0.22, "CONFIDENCE 82%", hi);
    },
  };

  /* ---------------------------------------------------------------------- */
  /* Lens renderer: glass ring frame + optional live scene, any 2D affine     */
  /* ---------------------------------------------------------------------- */
  function drawLens(ctx, DPR, A, o) {
    // A = [a0, a1, c0, c1, tx, ty] in CSS px per local unit; o = options
    const { r, w, c, fill, sheen, alpha, sheenAngle, sceneAlpha, scene, sceneState, time, pointer, pal, shadow, emphasis } = o;
    const tagA = o.tagAlpha ?? 0.55 + 0.45 * emphasis;
    const ro = r + w / 2, ri = r - w / 2;
    const set = () => ctx.setTransform(DPR * A[0], DPR * A[1], DPR * A[2], DPR * A[3], DPR * A[4], DPR * A[5]);
    const det = A[0] * A[3] - A[1] * A[2];
    const kpx = Math.sqrt(Math.abs(det)) || 1; // px per local unit
    set();
    ctx.globalAlpha = alpha;

    // live scene inside the lens
    if (o.part !== "band" && scene && sceneAlpha > 0.01 && Math.abs(det) > 1e-3) {
      ctx.save();
      ctx.beginPath(); ctx.arc(0, 0, ri, 0, TAU); ctx.clip();
      const bg = ctx.createRadialGradient(0, -ri * 0.3, 0, 0, 0, ri);
      bg.addColorStop(0, rgba(mixc(pal.ink, c, 0.14), 0.92 * sceneAlpha));
      bg.addColorStop(1, rgba(pal.ink, 0.9 * sceneAlpha));
      ctx.fillStyle = bg; ctx.fillRect(-ri, -ri, ri * 2, ri * 2);
      ctx.scale(ri, ri);
      ctx.globalAlpha = alpha * sceneAlpha * (0.72 + 0.28 * emphasis);
      const tags = [];
      const P = pointer ? { x: pointer.x / ri, y: pointer.y / ri } : null;
      Scenes[scene](ctx, time, P, 1 / (kpx * ri), pal, (x, y, text, col) => tags.push([x, y, text, col]), sceneState);
      ctx.restore();
      // tags in screen space
      for (const [x, y, text, col] of tags) {
        const sx = A[0] * x * ri + A[2] * y * ri + A[4], sy = A[1] * x * ri + A[3] * y * ri + A[5];
        const ta = alpha * sceneAlpha * tagA;
        if (ta > 0.02) { if (o.tagSink) o.tagSink.push([sx, sy, text, col, ta]); else drawTag(ctx, DPR, sx, sy, text, col, ta); }
      }
      set();
      ctx.globalAlpha = alpha;
    }

    if (o.part === "scene") return kpx;
    // glass band
    ctx.beginPath(); ctx.arc(0, 0, ro, 0, TAU); ctx.arc(0, 0, Math.max(0.0001, ri), 0, TAU, true);
    ctx.fillStyle = rgba(c, fill); ctx.fill();
    const hiC = mixc(c, WHITE, 0.45);
    if (ctx.createConicGradient) {
      const g = ctx.createConicGradient(sheenAngle, 0, 0);
      g.addColorStop(0, rgba(c, 0));
      g.addColorStop(0.09, rgba(hiC, sheen));
      g.addColorStop(0.21, rgba(c, 0));
      g.addColorStop(0.5, rgba(c, 0));
      g.addColorStop(0.6, rgba(hiC, sheen * 0.38));
      g.addColorStop(0.72, rgba(c, 0));
      g.addColorStop(1, rgba(c, 0));
      ctx.globalCompositeOperation = "lighter";
      if (shadow) { ctx.shadowColor = rgba(c, 0.55); ctx.shadowBlur = shadow; }
      ctx.fillStyle = g; ctx.fill();
      ctx.shadowBlur = 0; ctx.shadowColor = "transparent";
      ctx.globalCompositeOperation = "source-over";
    }
    ctx.lineWidth = 1 / kpx;
    ctx.strokeStyle = rgba(hiC, 0.55 + 0.3 * emphasis);
    ctx.beginPath(); ctx.arc(0, 0, ro, 0, TAU); ctx.stroke();
    ctx.strokeStyle = rgba(hiC, 0.22 + 0.2 * emphasis);
    ctx.beginPath(); ctx.arc(0, 0, ri, 0, TAU); ctx.stroke();
    return kpx;
  }

  /* ---------------------------------------------------------------------- */
  /* Section sheets: rounded sections that rise gently into place           */
  /* ---------------------------------------------------------------------- */
  // Stacking sections (see the CSS): each section sticks by its bottom edge, which needs its height.
  const stack = $$("main > .sheet");
  if (stack.length && !reduceMotion) {
    const setH = () => stack.forEach((s) => s.style.setProperty("--h", s.offsetHeight + "px"));
    setH();
    doc.classList.add("stack");
    window.addEventListener("load", setH);
    if ("ResizeObserver" in window) {
      const ro = new ResizeObserver(setH);
      stack.forEach((s) => ro.observe(s));
    }
  }

  // The pinned hero (see the CSS): one taller than the screen sticks by its bottom edge, so all of
  // it can be read. Once the sections after it have fully covered it, it is hidden.
  $$("main > .hero:first-child, main > .page-hero:first-child, main > .cover-hero:first-child").forEach((h) => {
    const later = $$(":scope > .sheet", h.parentElement);
    let covered = false, queued = false;
    const check = () => {
      queued = false;
      // the sections after it cover everything from the highest of their tops down; hide the hero only
      // with half a screen to spare, so a fast scroll back up never finds it still hidden
      let lead = Infinity;
      for (const s of later) lead = Math.min(lead, s.getBoundingClientRect().top);
      const c = lead <= Math.max(0, h.getBoundingClientRect().top) - window.innerHeight * 0.5;
      if (c !== covered) { covered = c; h.classList.toggle("is-covered", c); }
    };
    const fit = () => {
      h.style.setProperty("--hero-stick", Math.min(0, window.innerHeight - h.offsetHeight) + "px");
      check();
    };
    fit();
    window.addEventListener("resize", fit);
    window.addEventListener("load", fit);
    window.addEventListener("scroll", () => { if (!queued) { queued = true; requestAnimationFrame(check); } }, { passive: true });
    if ("ResizeObserver" in window) new ResizeObserver(fit).observe(h);
  });

  // Each sheet rises gently into place as it enters. With scroll-driven animations the CSS does
  // this on the compositor; older browsers get the same motion from this fallback.
  const sheets = $$(".sheet");
  if (sheets.length && !reduceMotion && !scrollTimelines) {
    let tops = [], vh = 0, queued = false;
    const lastLift = [];
    const update = () => {
      queued = false;
      const sy = window.scrollY;
      const still = document.documentElement.classList.contains("a11y-still");
      sheets.forEach((el, i) => {
        const p = clamp((sy + vh - tops[i]) / vh / 0.65);
        const lift = still ? 0 : Math.round(Math.pow(1 - p, 3) * rises[i] * 10) / 10;
        if (lift !== lastLift[i]) { lastLift[i] = lift; el.style.transform = lift ? `translate3d(0, ${lift}px, 0)` : ""; }
      });
    };
    let rises = [];
    const measure = () => {
      vh = window.innerHeight;
      tops = sheets.map(staticTop);
      rises = sheets.map((el) => parseFloat(getComputedStyle(el).getPropertyValue("--rise")) || 0);
      lastLift.length = 0;
      update();
    };
    window.addEventListener("scroll", () => { if (!queued) { queued = true; requestAnimationFrame(update); } }, { passive: true });
    window.addEventListener("resize", measure);
    window.addEventListener("load", measure);
    measure();
  }

  /* ---------------------------------------------------------------------- */
  /* Hero: the three Zefwih rings assemble into the logo, loosen into a     */
  /* calm formation with live use cases, and spread apart on hover          */
  /* ---------------------------------------------------------------------- */
  const heroCanvas = $("#hero-canvas");
  if (heroCanvas && heroCanvas.getContext) heroScene(heroCanvas);

  function heroScene(canvas) {
    const ctx = canvas.getContext("2d");
    const hero = canvas.closest(".hero") || canvas.parentElement;
    const games = canvas.getAttribute("data-theme") === "games";
    const pal = PALETTES[games ? "games" : "brand"];
    // Example sentences live in the page markup: <li class="lens-label" data-lens="mobility">…</li>
    const AREAS = games ? [] : $$(".lens-label[data-lens]", hero)
      .filter((el) => Scenes[el.getAttribute("data-lens")]).slice(0, 3)
      .map((el) => ({ el, scene: el.getAttribute("data-lens") }));
    const withScenes = AREAS.length === 3;
    if (withScenes) hero.classList.add("has-lenses");
    const D = 4.2;

    // Ring geometry measured from the logo mark (outer radius 1, y down).
    // `area` maps each ring to a use case: outer → mobility, mid → health, inner → industry.
    const rings = [
      { x: 0.13, y: -0.113, z: -0.3, r: 0.675, w: 0.194, c: pal.mid, fill: 0.07, sheen: 0.5, amp: [1.0, 0.8], ph: 0.4, dir: 1, spin: 0.19, area: 1 },
      { x: 0.277, y: -0.25, z: -0.15, r: 0.475, w: 0.177, c: pal.inner, fill: 0.13, sheen: 0.7, amp: [-0.85, 1.1], ph: 2.3, dir: -1, spin: -0.26, area: 2 },
      { x: 0, y: 0, z: 0, r: 0.905, w: 0.19, c: pal.outer, fill: 0.18, sheen: 0.85, amp: [1.2, -0.7], ph: 4.4, dir: 1, spin: 0.13, area: 0 },
    ];
    const LOGO_FILL = [0.2, 0.32, 0.4]; // per ring above: a touch more solid at rest, so the mark reads as the logo
    rings.forEach((rg, i) => { rg.phase = rg.ph; rg.state = {}; rg.emph = rg.area === 0 ? 1 : 0; rg.A = null; rg.frame = 0; rg.zNow = 0; rg.logoFill = LOGO_FILL[i]; });

    // Spread formation in R units, per area: [x, y, outer edge, z]
    let SPREAD = [[-0.37, 0.03, 0.57, 0.05], [0.44, -0.64, 0.43, -0.08], [0.42, 0.68, 0.41, -0.04]], labelDir = null;

    let W = 0, H = 0, DPR = 1, CX = 0, CY = 0, R = 0, LS = 1, alphaScale = 1, layout = "desktop", stage = false, small = false;
    function resize() {
      const rect = canvas.getBoundingClientRect();
      W = rect.width; H = rect.height;
      // full-screen canvas: cap the backing store at ~4.5 MP so large retina screens stay smooth
      DPR = Math.max(1, Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(4.5e6 / Math.max(1, W * H))));
      canvas.width = Math.round(W * DPR);
      canvas.height = Math.round(H * DPR);
      small = W < 760;
      stage = withScenes && W < 1100;
      if (stage) {
        // phones & tablets: the rings get their own stage above the copy (.hero.has-lenses)
        layout = "stage";
        // phones: a bigger, face-on mark (see BOLD below), so it reads clearly on a small screen
        R = small ? Math.min(W * 0.33, 128) : Math.min(W * 0.17, 128);
        LS = 0.84; CX = W * 0.5; CY = 72 + R * LS + 16; alphaScale = 1;
        const gap = small ? 0.95 : 1.45, lens = small ? 0.42 : 0.5;
        SPREAD = [[-gap, 0.08, lens, 0], [0, -0.1, lens, 0], [gap, 0.08, lens, 0]];
      } else if (W < 760) {
        LS = 1; layout = "mobile"; CX = W * 0.5; CY = Math.max(160, H * 0.21); R = Math.min(W * 0.4, H * 0.19); alphaScale = 0.85;
      } else if (W < 1100) {
        LS = 1; layout = "tablet"; CX = W * 0.72; CY = H * 0.4; R = Math.min(W, H) * 0.28; alphaScale = 0.8;
      } else {
        layout = "desktop"; alphaScale = 1; LS = withScenes ? 0.86 : 1;
        R = Math.min(W * 0.19, H * 0.3);
        CX = W * 0.75; CY = H * 0.5;
        // The rings fill the visual column beside the copy and sit centred in it, on the copy's
        // middle line. The resting mark spans 80% of the column, so the spread lenses still fit.
        const vis = $(".hero-visual", hero);
        if (vis && vis.offsetWidth) {
          const at = (el) => { let x = 0, y = 0; for (let n = el; n; n = n.offsetParent) { x += n.offsetLeft; y += n.offsetTop; } return { x, y }; };
          const cv = at(canvas), vb = at(vis), m = Math.min(vis.offsetWidth, vis.offsetHeight);
          R = (m * 0.4) / LS;
          CX = vb.x - cv.x + vis.offsetWidth / 2;
          // with a caption under the mark, lift the mark so mark and caption sit centred together
          CY = vb.y - cv.y + vis.offsetHeight / 2 - (withScenes ? 30 : 0);
        }
        SPREAD = [[-0.37, 0.03, 0.57, 0.05], [0.44, -0.64, 0.43, -0.08], [0.42, 0.68, 0.41, -0.04]];
        // where each sentence sits beside its lens when spread
        const d = (a) => [Math.cos(a * Math.PI), Math.sin(a * Math.PI)];
        labelDir = [d(0.8), d(-0.85), d(0.5)];
      }
    }

    // pointer
    let ptr = null, curX = 0, curY = 0, hovered = -1, pressed = false;
    const local = (rg, px, py) => {
      const A = rg.A; if (!A) return null;
      const det = A[0] * A[3] - A[1] * A[2]; if (Math.abs(det) < 1e-6) return null;
      const dx = px - A[4], dy = py - A[5];
      return { x: (A[3] * dx - A[2] * dy) / det, y: (-A[1] * dx + A[0] * dy) / det };
    };
    const toCanvas = (e) => { const rc = canvas.getBoundingClientRect(); return { x: e.clientX - rc.left, y: e.clientY - rc.top }; };
    window.addEventListener("pointermove", (e) => { if (e.pointerType === "mouse" || pressed) ptr = toCanvas(e); }, { passive: true });
    hero.addEventListener("pointerleave", (e) => { if (e.pointerType === "mouse") ptr = null; });
    function hitTest(px, py, margin) {
      let best = -1, bestZ = -Infinity;
      rings.forEach((rg, i) => {
        const l = local(rg, px, py);
        if (l && Math.hypot(l.x, l.y) < rg.frame * margin && rg.zNow > bestZ) { best = i; bestZ = rg.zNow; }
      });
      return best;
    }

    // timeline & state
    let time = 0, active = 0, lastSwitch = 0, userHold = 0, explode = 0, merge = 0;
    let loosen = 0, spreadRaw = 0, spread = 0, lastOver = -10, labelHover = false, touchSpread = false, introTyped = false;
    const tSettle = 2.8, tLoosen = 3.3, tLoosenDur = 1.1;

    // labels sit beside their ring; the active one types its sentence
    let typeTimer = 0;
    AREAS.forEach((a, i) => {
      const say = $(".lens-say", a.el);
      a.text = say ? say.textContent.trim() : "";
      if (say) {
        const ghost = document.createElement("span"); ghost.className = "lens-ghost"; ghost.textContent = a.text;
        const typed = document.createElement("span"); typed.className = "lens-typed"; typed.setAttribute("aria-hidden", "true"); typed.textContent = a.text;
        say.replaceChildren(ghost, typed);
        a.typed = typed;
      }
      a.el.addEventListener("mouseenter", () => { labelHover = true; setActive(i, true); });
      a.el.addEventListener("mouseleave", () => { labelHover = false; });
    });
    function typeLabel(i) {
      clearInterval(typeTimer);
      AREAS.forEach((a) => { if (a.typed) a.typed.textContent = a.text; a.el.classList.remove("is-typing"); });
      const a = AREAS[i];
      if (!a || !a.typed || reduceMotion) return;
      let n = 0;
      a.typed.textContent = "";
      a.el.classList.add("is-typing");
      typeTimer = setInterval(() => {
        n++;
        a.typed.textContent = a.text.slice(0, n);
        if (n >= a.text.length) { clearInterval(typeTimer); setTimeout(() => a.el.classList.remove("is-typing"), 900); }
      }, 38);
    }
    // the statement above the headline is wired to the rings
    const node = $(".hero-node", hero);
    const hlAct = $('.hl[data-hl="act"]', hero), hlTrust = $('.hl[data-hl="trust"]', hero);
    let pulseAt = -10, wire = null;
    // the statement waits for the intro: it fades in with the first use case, then its wire grows into the ring
    const statement = $(".hero-statement", hero);
    let sayAt = -1;
    const showStatement = () => { if (statement) statement.classList.add("is-shown"); };
    if (withScenes) setTimeout(showStatement, 9000); // never leave it hidden if the loop is held up
    function setActive(i, byUser) {
      if (byUser) userHold = time + 6;
      if (i === active) return;
      active = i; lastSwitch = time;
      if (introTyped) { typeLabel(i); pulseAt = time; }
    }

    hero.addEventListener("pointerdown", (e) => {
      if (!withScenes || loosen < 0.6 || e.target.closest("a,button,.lens-label")) return;
      const p = toCanvas(e), hit = hitTest(p.x, p.y, 1.05);
      if (e.pointerType !== "mouse") {
        // touch: tap the rings to spread them, tap elsewhere to close
        if (hit < 0) { touchSpread = false; return; }
        pressed = true; ptr = p;
        touchSpread = true; lastOver = time;
        setActive(rings[hit].area, true);
        return;
      }
      if (hit < 0) return;
      ptr = p;
      if (spread < 0.8) { lastOver = time; return; }
      setActive(rings[hit].area, true);
    });
    window.addEventListener("pointerup", () => { if (pressed) { pressed = false; setTimeout(() => { if (!pressed) ptr = null; }, 1600); } });

    // ambient dust
    const dust = Array.from({ length: window.innerWidth < 760 ? 14 : 80 }, () => ({
      x: (Math.random() - 0.5) * 4.6, y: (Math.random() - 0.5) * 3.2, z: (Math.random() - 0.5) * 2.4,
      s: 0.5 + Math.random() * 1.1, tw: Math.random() * TAU, v: 0.01 + Math.random() * 0.02,
    }));

    const rotXY = (rx, ry) => {
      const cx = Math.cos(rx), sx = Math.sin(rx), cy = Math.cos(ry), sy = Math.sin(ry);
      return [[cy, 0, sy], [sx * sy, cx, -sx * cy], [-cx * sy, sx, cx * cy]];
    };
    const mul = (A, B) => A.map((row) => [0, 1, 2].map((j) => row[0] * B[0][j] + row[1] * B[1][j] + row[2] * B[2][j]));
    const app = (M, v) => [M[0][0] * v[0] + M[0][1] * v[1] + M[0][2] * v[2], M[1][0] * v[0] + M[1][1] * v[1] + M[1][2] * v[2], M[2][0] * v[0] + M[2][1] * v[1] + M[2][2] * v[2]];

    function step(dt) {
      time += dt;
      const settle = smooth(clamp((time - 0.15) / tSettle));
      const omega = 0.55 + 2.4 * Math.sin(Math.PI * settle);
      rings.forEach((rg) => { rg.phase += dt * omega * rg.dir; });
      dust.forEach((d) => { d.y -= d.v * dt; if (d.y < -1.6) d.y += 3.2; });

      // scroll: rings close back into the logo, then drift apart and fade
      const sy = window.scrollY || 0;
      merge += (clamp(sy / (H * 0.45)) - merge) * Math.min(1, dt * 8);
      explode += (clamp((sy - H * 0.25) / (H * 0.6)) - explode) * Math.min(1, dt * 8);

      // pointer tilt
      let tx, ty;
      if (ptr && ptr.y < H && ptr.y > 0) { tx = clamp((ptr.x - CX) / (W * 0.5), -1, 1); ty = clamp((ptr.y - CY) / (H * 0.5), -1, 1); }
      else { tx = Math.sin(time * 0.23) * 0.45; ty = Math.cos(time * 0.19) * 0.35; }
      curX += (tx - curX) * Math.min(1, dt * 2.4);
      curY += (ty - curY) * Math.min(1, dt * 2.4);

      // logo at rest (cycling through its three layers); hover → spread apart; leave → regroup
      loosen = withScenes ? easeInOut(clamp((time - tLoosen) / tLoosenDur)) : 0;
      const over = ptr && loosen > 0.6 ? hitTest(ptr.x, ptr.y, 1.12) : -1;
      if (over >= 0 || labelHover || touchSpread) lastOver = time;
      const target = withScenes && loosen > 0.6 && merge < 0.5 && time - lastOver < 0.7 ? 1 : 0;
      spreadRaw += (target - spreadRaw) * Math.min(1, dt * (target ? 4.2 : 3));
      spread = smooth(spreadRaw);

      hovered = spread > 0.85 ? over : -1;
      if (withScenes) {
        // the first use case gets its full turn too: its clock starts when it appears, not at page load
        if (!introTyped && loosen > 0.7) { introTyped = true; typeLabel(active); pulseAt = time; lastSwitch = time; sayAt = time; showStatement(); }
        if (hlAct) hlAct.classList.toggle("is-lit", time - pulseAt < 2.6 && merge < 0.5);
        if (hlTrust) hlTrust.classList.toggle("is-lit", spread > 0.5);
        if (hovered >= 0) setActive(rings[hovered].area, true);
        if (loosen > 0.95 && hovered < 0 && time > userHold && time - lastSwitch > 5.2) setActive((active + 1) % AREAS.length, false);
        hero.style.cursor = over >= 0 ? "pointer" : "";
      }
      rings.forEach((rg) => { rg.emph += ((rg.area === active ? 1 : 0) - rg.emph) * Math.min(1, dt * 4); });
      return settle;
    }

    function draw(settle) {
      ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
      ctx.clearRect(0, 0, W, H);
      const un = 1 - settle;
      const k = loosen * (1 - merge);   // use-case layer: active ring lights up its scene and sentence (only once the intro spin is over)
      const sp = spread * k;            // 0 = the logo, 1 = spread apart
      const alpha = alphaScale * clamp(time / 1.0) * (1 - explode * 0.75);
      if (alpha < 0.004) { placeLabels(0, k, sp, 0); return; }
      const gScale = (0.84 + 0.16 * settle) * (1 + explode * 0.1);
      const Rs = R * gScale;
      const tiltK = 1 - k * 0.35 - sp * 0.4;
      // phones: the rings stay almost face-on (a round, square-ish mark), with bolder bands
      const TK = small ? 0.4 : 1, BOLD = small ? 1.45 : 1;
      const G = rotXY((-curY * 0.26 * tiltK + explode * 0.3) * TK, (curX * 0.34 * tiltK + un * 0.6) * TK);

      // soft backdrop glow
      const glow = ctx.createRadialGradient(CX, CY, 0, CX, CY, Rs * (1.8 + sp * 0.5));
      glow.addColorStop(0, rgba(pal.outer, 0.13 * alpha));
      glow.addColorStop(1, rgba(pal.outer, 0));
      ctx.globalAlpha = 1;
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, W, H);

      // dust
      for (const d of dust) {
        const p = app(G, [d.x, d.y, d.z]);
        const s = D / (D - p[2]);
        const x = CX + p[0] * Rs * s, y = CY + p[1] * Rs * s;
        if (x < -4 || x > W + 4 || y < -4 || y > H + 4) continue;
        const a = (0.12 + 0.28 * (0.5 + 0.5 * Math.sin(time * 1.3 + d.tw))) * (0.6 + 0.4 * (p[2] + 1.2) / 2.4) * alpha;
        ctx.fillStyle = rgba(pal.dust, a);
        const z = d.s * s;
        ctx.fillRect(x - z / 2, y - z / 2, z, z);
      }

      // pose per ring: logo geometry at rest, lenses when spread
      const spreadL = 1 + un * 0.5 + explode * 0.6;
      rings.forEach((rg) => {
        const T = SPREAD[rg.area], e = rg.emph;
        rg.pos = [
          lerp(rg.x * spreadL * LS, T[0], sp),
          lerp(rg.y * spreadL * LS, T[1], sp),
          lerp(rg.z * (1 + un * 2 + explode * 3) + e * k * 0.06, T[3] + e * 0.15, sp),
        ];
        rg.edge = lerp((rg.r + rg.w / 2) * LS, T[2] * (1 + e * 0.05), sp);
        rg.zNow = rg.pos[2];
      });
      const order = rings.map((_, i) => i).sort((a, b) => rings[a].zNow - rings[b].zNow);

      const poses = order.map((i) => {
        const rg = rings[i], e = rg.emph;
        let amp = lerp(un * 1.3 + 0.035 + explode * 1.0, 0.03, Math.max(k, sp)) * TK;
        let rx = amp * rg.amp[0] * Math.sin(rg.phase), ry = amp * rg.amp[1] * Math.cos(rg.phase);
        // a lens under the pointer turns toward it
        if (sp > 0.5 && ptr && rg.A) {
          const l = local(rg, ptr.x, ptr.y);
          if (l && Math.hypot(l.x, l.y) < rg.frame * 1.4) { rx += clamp(-l.y / rg.frame, -1, 1) * 0.2 * sp; ry += clamp(l.x / rg.frame, -1, 1) * 0.26 * sp; }
        }
        const M = mul(G, rotXY(rx, ry));
        const p = app(G, rg.pos);
        const s = D / (D - p[2]);
        const kk = Rs * s;
        const A = [M[0][0] * kk, M[1][0] * kk, M[0][1] * kk, M[1][1] * kk, CX + p[0] * Rs * s, CY + p[1] * Rs * s];
        rg.A = A;
        rg.frame = rg.edge;
        const frameW = lerp(rg.w * LS * BOLD, small ? 0.08 : 0.05, sp);
        const radius = rg.edge - frameW / 2;
        const lp = ptr ? local(rg, ptr.x, ptr.y) : null;
        const sceneA = withScenes ? k * lerp(e * 0.9, 1, sp) : 0;
        return {
          i, rg, A, frameW, radius,
          opts: {
            r: radius, w: frameW, c: rg.c, pal,
            fill: lerp(rg.logoFill + (small ? 0.12 : 0) + e * k * 0.26, 0.12, sp),
            sheen: rg.sheen * (0.7 + 0.3 * (1 - Math.abs(M[2][2]))) * (1 + e * 0.35 * k) * lerp(1, 0.45 + 0.55 * e, k * (1 - sp)),
            sheenAngle: time * rg.spin * (1 + (hovered === i ? 1.5 : 0)) + rg.ph,
            // at rest the active layer reads solid, the other two recede
            alpha: alpha * lerp(1, lerp(0.2 + 0.8 * e, 0.62 + 0.38 * e, sp), k),
            scene: withScenes ? AREAS[rg.area].scene : null,
            sceneAlpha: sceneA,
            sceneState: rg.state,
            time,
            pointer: sceneA > 0.5 && lp && Math.hypot(lp.x, lp.y) < radius - frameW / 2 ? lp : null,
            emphasis: e,
            tagAlpha: stage ? e * e : lerp(e * e, 0.55 + 0.45 * e, sp),
            shadow: small ? 0 : 18,
          },
        };
      });

      // pass 1: the scenes, under every ring (so the logo always reads as the logo)
      const tags = [];
      for (const q of poses) if (q.opts.sceneAlpha > 0.01) drawLens(ctx, DPR, q.A, { ...q.opts, part: "scene", tagSink: tags });
      // pass 2: the glass rings (their sheen is the moving glow)
      for (const q of poses) drawLens(ctx, DPR, q.A, { ...q.opts, part: "band" });
      for (const [x, y, text, col, a] of tags) drawTag(ctx, DPR, x, y, text, col, a);
      ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
      ctx.globalAlpha = 1;
      drawWire(alpha * k * (sayAt < 0 ? 0 : smooth(clamp((time - sayAt - 0.5) / 1.0))));
      placeLabels(alpha, k, sp, Rs);
    }

    // a hairline from the end of "…act and decide for us." into the active ring
    function drawWire(a) {
      if (!node || stage || a < 0.02) return;
      const rg = rings.find((r) => r.area === active);
      if (!rg || !rg.A) return;
      const nr = node.getBoundingClientRect(), cr = canvas.getBoundingClientRect();
      if (!nr.width) return;
      const sx = nr.right - cr.left + 8, sy = nr.top + nr.height / 2 - cr.top;
      const A = rg.A, cx = A[4], cy = A[5];
      const rs = Math.sqrt(Math.abs(A[0] * A[3] - A[1] * A[2])) * rg.frame;
      let dx = sx - cx, dy = sy - cy; const dl = Math.hypot(dx, dy) || 1; dx /= dl; dy /= dl;
      const tx = cx + dx * (rs + 4), ty = cy + dy * (rs + 4);
      if (!wire) wire = { x: tx, y: ty };
      wire.x += (tx - wire.x) * 0.12; wire.y += (ty - wire.y) * 0.12;
      const ex = wire.x, ey = wire.y, reach = Math.min(220, Math.hypot(ex - sx, ey - sy) * 0.45);
      const path = () => { ctx.beginPath(); ctx.moveTo(sx, sy); ctx.bezierCurveTo(sx + reach, sy, ex + dx * reach, ey + dy * reach, ex, ey); };
      ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
      ctx.lineCap = "round";
      // base hairline
      const base = ctx.createLinearGradient(sx, sy, ex, ey);
      base.addColorStop(0, rgba(pal.hi, 0.5 * a)); base.addColorStop(1, rgba(rg.c, 0.28 * a));
      ctx.strokeStyle = base; ctx.lineWidth = 1; path(); ctx.stroke();
      // flowing signal toward the ring
      ctx.setLineDash([2, 12]); ctx.lineDashOffset = -time * 26;
      ctx.strokeStyle = rgba(pal.hi, 0.55 * a); ctx.lineWidth = 1.4; path(); ctx.stroke();
      ctx.setLineDash([]);
      // a light sweep each time a new layer takes over
      const pt = (time - pulseAt) / 1.1;
      if (pt > 0 && pt < 1.25) {
        const g = ctx.createLinearGradient(sx, sy, ex, ey), c0 = clamp(pt - 0.22), c1 = clamp(pt);
        g.addColorStop(0, rgba(pal.hi, 0)); g.addColorStop(c0, rgba(pal.hi, 0));
        g.addColorStop(Math.max(c0, c1 - 0.001), rgba(mixc(pal.hi, WHITE, 0.5), 0.95 * a * (1 - clamp((pt - 1) / 0.25))));
        g.addColorStop(Math.min(1, c1 + 0.001), rgba(pal.hi, 0)); g.addColorStop(1, rgba(pal.hi, 0));
        ctx.strokeStyle = g; ctx.lineWidth = 1.8; path(); ctx.stroke();
      }
      // landing mark on the ring
      ctx.strokeStyle = rgba(mixc(rg.c, WHITE, 0.4), 0.7 * a); ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(ex, ey, 3.5 + Math.max(0, 1 - Math.abs(pt - 1) * 4) * 3, 0, TAU); ctx.stroke();
      ctx.lineCap = "butt";
    }

    // example sentences: one caption under the logo at rest, one beside each lens when spread
    const labelNav = withScenes ? AREAS[0].el.parentElement : null;
    function placeLabels(alpha, k, sp, Rs) {
      if (!withScenes) return;
      labelNav.classList.toggle("is-row", stage && sp > 0.5);
      const vis = clamp((k - 0.5) / 0.5) * clamp(alpha * 1.4);
      const capX = CX, capY = CY + Rs * LS + (stage ? 14 : 24);
      rings.forEach((rg) => {
        const a = AREAS[rg.area], el = a.el, A = rg.A;
        if (!A) return;
        const rs = Math.sqrt(Math.abs(A[0] * A[3] - A[1] * A[2])) * rg.frame;
        const e = rg.emph;
        let bx, by, bax, bay;
        if (stage) { bx = A[4]; by = A[5] + rs + 10; bax = -50; bay = 0; }
        else {
          const [vx, vy] = labelDir[rg.area];
          bx = A[4] + vx * (rs + 14); by = A[5] + vy * (rs + 14);
          bax = -50 + 50 * clamp(vx * 1.6, -1, 1); bay = -50 + 50 * clamp(vy * 1.6, -1, 1);
        }
        const x = lerp(capX, bx, sp), y = lerp(capY, by, sp);
        const ax = lerp(-50, bax, sp), ay = lerp(0, bay, sp);
        el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(${ax.toFixed(1)}%, ${ay.toFixed(1)}%)`;
        const o = vis * lerp(e * e * e, 0.6 + 0.4 * e, sp);
        el.style.opacity = o.toFixed(3);
        el.style.visibility = o > 0.02 ? "visible" : "hidden";
        el.classList.toggle("is-active", rg.area === active);
      });
    }

    resize();
    const redrawStatic = () => { if (reduceMotion) { draw(1); draw(1); } };
    if ("ResizeObserver" in window) {
      const ro = new ResizeObserver(() => { resize(); redrawStatic(); });
      ro.observe(canvas);
      const copyEl = $(".hero-copy", hero);
      if (copyEl) ro.observe(copyEl); // web fonts change the headline height after first paint
      const visEl = $(".hero-visual", hero);
      if (visEl) ro.observe(visEl);
    } else window.addEventListener("resize", () => { resize(); redrawStatic(); });

    if (reduceMotion) {
      // no motion: show the three use cases side by side, fully labelled
      time = 9; introTyped = true; sayAt = 0; showStatement();
      loosen = withScenes ? 1 : 0; spreadRaw = spread = withScenes ? 1 : 0;
      rings.forEach((rg) => { rg.emph = rg.area === active ? 1 : 0; });
      draw(1); draw(1);
      return;
    }
    let t0 = performance.now(), running = true, visible = true, frozen = false;
    // A pinned hero stays "on screen" while the first section covers it: stop drawing once it is hidden.
    const covered = () => (window.scrollY || 0) > hero.offsetHeight + 8;
    const wake = () => { if (!running && visible && !document.hidden && !covered()) { running = true; t0 = performance.now(); requestAnimationFrame(frame); } };
    window.addEventListener("scroll", wake, { passive: true });
    function frame(now) {
      if (!running) return;
      if (covered()) { running = false; return; }
      let dt = Math.min(0.05, (now - t0) / 1000); t0 = now;
      // "Stop animations" (accessibility menu): fast-forward the intro once, then hold this frame
      if (document.documentElement.classList.contains("a11y-still")) {
        if (!frozen) { for (let i = 0; i < 160; i++) step(0.05); frozen = true; }
        dt = 0;
        const sy = window.scrollY || 0; // scrolling still closes and fades the rings, just without easing
        merge = clamp(sy / (H * 0.45)); explode = clamp((sy - H * 0.25) / (H * 0.6));
      } else frozen = false;
      const settle = step(dt);
      draw(settle);
      requestAnimationFrame(frame);
    }
    const io = new IntersectionObserver(([en]) => {
      visible = en.isIntersecting;
      if (visible) wake();
      else running = false;
    });
    io.observe(canvas);
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) running = false;
      else wake();
    });
    requestAnimationFrame(frame);
  }

  /* ---------------------------------------------------------------------- */
  /* Standalone scenes: <div data-scene="mobility|health|robotics|logistics| */
  /* security|finance" [data-shape="rect"]>. Lens by default; rect frames   */
  /* stand in for project imagery that is still to come.                    */
  /* ---------------------------------------------------------------------- */
  $$("[data-scene]").forEach((host) => {
    const scene = host.getAttribute("data-scene");
    if (!Scenes[scene]) return;
    const rect = host.getAttribute("data-shape") === "rect";
    const pal = PALETTES[host.getAttribute("data-palette") === "games" ? "games" : "brand"];
    const ringColor = { mobility: pal.outer, health: pal.mid, robotics: pal.inner, logistics: pal.outer, security: pal.inner, finance: pal.mid }[scene] || pal.outer;
    const cv = document.createElement("canvas");
    cv.className = "lens-canvas";
    cv.setAttribute("aria-hidden", "true");
    host.prepend(cv);
    const ctx = cv.getContext("2d");
    const st = {};
    let W = 0, H = 0, DPR = 1, time = Math.random() * 20, ptr = null, hover = 0, running = false, t0 = 0;
    const resize = () => {
      const rc = cv.getBoundingClientRect();
      W = rc.width; H = rect ? rc.height : rc.width;
      DPR = Math.max(1, Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(3e6 / Math.max(1, W * H)))); // wide scenes: cap the pixel count
      cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR);
    };
    const drawRect = () => {
      ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
      ctx.clearRect(0, 0, W, H);
      const s = Math.min(W / 2.1, H / 1.42), cx = W / 2, cy = H / 2;
      // faint blueprint grid
      ctx.strokeStyle = rgba(pal.mid, 0.05); ctx.lineWidth = 1; ctx.beginPath();
      for (let x = (cx % 32); x < W; x += 32) { ctx.moveTo(x, 0); ctx.lineTo(x, H); }
      for (let y = (cy % 32); y < H; y += 32) { ctx.moveTo(0, y); ctx.lineTo(W, y); }
      ctx.stroke();
      ctx.setTransform(DPR * s, 0, 0, DPR * s, DPR * cx, DPR * cy);
      const tags = [];
      const P = ptr ? { x: (ptr.x - cx) / s, y: (ptr.y - cy) / s } : null;
      Scenes[scene](ctx, time, P, 1 / s, pal, (x, y, text, col) => tags.push([x, y, text, col]), st);
      for (const [x, y, text, col] of tags) drawTag(ctx, DPR, cx + x * s, cy + y * s, text, col, 0.95);
    };
    const drawRound = () => {
      ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
      ctx.clearRect(0, 0, W, W);
      const k = W / 2 - 2;
      const p = ptr ? { x: ptr.x - W / 2, y: ptr.y - W / 2 } : null;
      const tilt = p ? 0.12 * hover : 0;
      const rx = p ? -(p.y / k) * tilt : 0, ry = p ? (p.x / k) * tilt : 0;
      const A = [Math.cos(ry) * k, Math.sin(rx) * Math.sin(ry) * k, 0, Math.cos(rx) * k, W / 2, W / 2];
      drawLens(ctx, DPR, A, {
        r: 0.975, w: 0.05, c: ringColor, pal, fill: 0.14, sheen: 0.75, sheenAngle: time * 0.18,
        alpha: 1, scene, sceneAlpha: 1, sceneState: st, time,
        pointer: p && Math.hypot(p.x, p.y) < k * 0.95 ? { x: p.x / k, y: p.y / k } : null,
        emphasis: 0.6 + 0.4 * hover, tagAlpha: 0.35 + 0.65 * hover, shadow: 0,
      });
    };
    const draw = rect ? drawRect : drawRound;
    const loop = (now) => {
      if (!running) return;
      const dt = Math.min(0.05, (now - t0) / 1000); t0 = now;
      if (!document.documentElement.classList.contains("a11y-still")) time += dt;
      hover += ((ptr ? 1 : 0) - hover) * Math.min(1, dt * 6);
      draw();
      requestAnimationFrame(loop);
    };
    const pos = (e) => { const rc = cv.getBoundingClientRect(); return { x: e.clientX - rc.left, y: e.clientY - rc.top }; };
    const zone = host.closest("[data-scene-zone]") || host;
    zone.addEventListener("pointermove", (e) => { ptr = pos(e); });
    zone.addEventListener("pointerleave", () => { ptr = null; });
    resize();
    if ("ResizeObserver" in window) new ResizeObserver(() => { resize(); if (!running) draw(); }).observe(cv);
    if (reduceMotion) { draw(); return; }
    new IntersectionObserver(([en]) => {
      if (en.isIntersecting && !running) { running = true; t0 = performance.now(); requestAnimationFrame(loop); }
      else if (!en.isIntersecting) running = false;
    }, { rootMargin: "80px" }).observe(cv);
  });

  /* ---------------------------------------------------------------------- */
  /* Accessibility menu (bottom left) and back to top (bottom right)        */
  /* ---------------------------------------------------------------------- */
  (() => {
    const KEY = "zefwih-a11y";
    const root = document.documentElement;
    const icon = (id) => `<svg class="icon" aria-hidden="true"><use href="/assets/icons/sprite.svg#i-${id}"/></svg>`;
    let state = {};
    try { state = JSON.parse(localStorage.getItem(KEY) || "{}") || {}; } catch (e) { state = {}; }

    const STEPS = {
      font: { min: 0.9, max: 1.5, step: 0.1 },
      line: { min: 1, max: 1.75, step: 0.25 },
    };
    const PROFILES = [
      { id: "vision", label: "Vision impaired", desc: "Larger, more legible text and clearer links", set: { font: 1.2, readable: true, links: true, cursor: true } },
      { id: "seizure", label: "Seizure safe", desc: "Stops motion and reduces colour", set: { still: true, lowsat: true } },
      { id: "adhd", label: "ADHD friendly", desc: "A reading mask and no motion", set: { mask: true, still: true } },
      { id: "blind", label: "Blindness", desc: "Fewer distractions, clearer focus", set: { still: true, highlight: true } },
      { id: "epilepsy", label: "Epilepsy safe", desc: "Dims colours and stops all motion", set: { still: true, dim: true } },
    ];
    const GROUPS = [
      { title: "Content", items: [
        { id: "font", label: "Font size", stepper: true },
        { id: "line", label: "Line height", stepper: true },
        { id: "readable", label: "Readable font" },
        { id: "cursor", label: "Big cursor" },
        { id: "letter", label: "Letter spacing" },
        { id: "align", label: "Align text left" },
        { id: "weight", label: "Bold text" },
      ] },
      { title: "Colour", items: [
        { id: "light", label: "Light contrast", off: ["contrast"] },
        { id: "contrast", label: "High contrast", off: ["light"] },
        { id: "mono", label: "Monochrome" },
      ] },
      { title: "Orientation", items: [
        { id: "rline", label: "Reading line" },
        { id: "mask", label: "Reading mask" },
        { id: "noimg", label: "Hide images" },
        { id: "highlight", label: "Highlight content" },
        { id: "still", label: "Stop animations" },
        { id: "links", label: "Highlight links" },
      ] },
    ];

    const apply = () => {
      [...root.classList].filter((c) => c.startsWith("a11y-")).forEach((c) => root.classList.remove(c));
      Object.entries(state).forEach(([k, v]) => {
        if (v === true) root.classList.add("a11y-" + k);
        else if (typeof v === "number" && v !== 1) { root.classList.add("a11y-" + k); root.style.setProperty("--a11y-" + k, v); }
      });
      Object.keys(STEPS).forEach((k) => { if (!(typeof state[k] === "number" && state[k] !== 1)) root.style.removeProperty("--a11y-" + k); });
      try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) {}
      sync();
    };

    // UI
    const ui = document.createElement("div");
    ui.className = "a11y-ui";
    ui.innerHTML = `
      <button class="float-btn a11y-toggle" type="button" aria-expanded="false" aria-controls="a11y-panel" aria-label="Accessibility settings">${icon("access")}</button>
      <div class="a11y-scrim" hidden></div>
      <section class="a11y-panel" id="a11y-panel" role="dialog" aria-modal="true" aria-labelledby="a11y-title" hidden>
        <header class="a11y-head">
          <h2 id="a11y-title">Accessibility</h2>
          <button class="a11y-close" type="button" aria-label="Close accessibility settings">${icon("close")}</button>
        </header>
        <div class="a11y-body">
          <h3 class="a11y-group">Profiles</h3>
          <ul class="a11y-profiles" role="list">
            ${PROFILES.map((p) => `<li><button type="button" class="a11y-profile" data-profile="${p.id}" aria-pressed="false"><span><strong>${p.label}</strong><small>${p.desc}</small></span><i class="a11y-switch" aria-hidden="true"></i></button></li>`).join("")}
          </ul>
          ${GROUPS.map((g) => `
            <h3 class="a11y-group">${g.title}</h3>
            <div class="a11y-grid">
              ${g.items.map((it) => it.stepper
                ? `<div class="a11y-tile a11y-stepper" data-step="${it.id}"><span class="a11y-label" id="a11y-l-${it.id}">${it.label}</span>
                     <div class="a11y-step-row"><button type="button" data-dir="-1" aria-label="Decrease ${it.label.toLowerCase()}">−</button><output aria-live="polite" aria-labelledby="a11y-l-${it.id}">100%</output><button type="button" data-dir="1" aria-label="Increase ${it.label.toLowerCase()}">+</button></div></div>`
                : `<button type="button" class="a11y-tile" data-toggle="${it.id}" aria-pressed="false">${it.label}</button>`).join("")}
            </div>`).join("")}
        </div>
        <footer class="a11y-foot">
          <a class="text-link" href="#main" data-a11y-skip>Skip to content</a>
          <button type="button" class="btn btn-ghost btn-sm" data-a11y-reset>Reset settings</button>
        </footer>
      </section>
      <button class="float-btn to-top" type="button" aria-label="Back to top" tabindex="-1">${icon("arrow-up")}</button>
      <div class="a11y-ov-line" aria-hidden="true"></div>
      <div class="a11y-ov-mask" aria-hidden="true"><i></i><i></i></div>`;
    document.body.appendChild(ui);

    const panel = $(".a11y-panel", ui), toggle = $(".a11y-toggle", ui), scrim = $(".a11y-scrim", ui);
    const sync = () => {
      $$("[data-toggle]", ui).forEach((b) => b.setAttribute("aria-pressed", state[b.dataset.toggle] === true));
      $$("[data-step]", ui).forEach((t) => { const v = state[t.dataset.step] || 1; $("output", t).textContent = Math.round(v * 100) + "%"; t.classList.toggle("is-on", v !== 1); });
      $$("[data-profile]", ui).forEach((b) => b.setAttribute("aria-pressed", (state.profiles || []).includes(b.dataset.profile)));
    };

    ui.addEventListener("click", (e) => {
      const t = e.target.closest("button, a");
      if (!t || !ui.contains(t)) return;
      if (t.dataset.toggle) {
        const id = t.dataset.toggle, item = GROUPS.flatMap((g) => g.items).find((i) => i.id === id);
        state[id] = !state[id];
        if (state[id] && item.off) item.off.forEach((o) => { state[o] = false; });
        apply();
      } else if (t.dataset.dir) {
        const id = t.closest("[data-step]").dataset.step, s = STEPS[id];
        const v = Math.round(((state[id] || 1) + s.step * Number(t.dataset.dir)) * 100) / 100;
        state[id] = Math.min(s.max, Math.max(s.min, v));
        apply();
      } else if (t.dataset.profile) {
        const p = PROFILES.find((x) => x.id === t.dataset.profile);
        const on = !(state.profiles || []).includes(p.id);
        state.profiles = (state.profiles || []).filter((x) => x !== p.id).concat(on ? [p.id] : []);
        Object.entries(p.set).forEach(([k, v]) => { state[k] = on ? v : (typeof v === "number" ? 1 : false); });
        apply();
      } else if (t.hasAttribute("data-a11y-reset")) {
        state = {}; apply();
      } else if (t.hasAttribute("data-a11y-skip")) {
        close(false);
      }
    });

    let lastFocus = null;
    const open = () => {
      lastFocus = document.activeElement;
      panel.hidden = false; scrim.hidden = false;
      requestAnimationFrame(() => { panel.classList.add("is-open"); scrim.classList.add("is-open"); });
      toggle.setAttribute("aria-expanded", "true");
      $(".a11y-close", panel).focus();
    };
    const close = (restore = true) => {
      panel.classList.remove("is-open"); scrim.classList.remove("is-open");
      toggle.setAttribute("aria-expanded", "false");
      setTimeout(() => { panel.hidden = true; scrim.hidden = true; }, 260);
      if (restore && lastFocus) lastFocus.focus();
    };
    toggle.addEventListener("click", () => (panel.hidden ? open() : close()));
    $(".a11y-close", panel).addEventListener("click", () => close());
    scrim.addEventListener("click", () => close());
    document.addEventListener("keydown", (e) => {
      if (panel.hidden) return;
      if (e.key === "Escape") { e.preventDefault(); close(); }
      if (e.key === "Tab") { // keep focus inside the dialog
        const f = $$("button, a[href], output", panel).filter((x) => x.tagName !== "OUTPUT");
        const first = f[0], last = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    });

    // reading line and reading mask follow the pointer
    const rline = $(".a11y-ov-line", ui), mask = $(".a11y-ov-mask", ui);
    window.addEventListener("pointermove", (e) => {
      if (state.rline) rline.style.transform = `translateY(${e.clientY}px)`;
      if (state.mask) mask.style.setProperty("--y", e.clientY + "px");
    }, { passive: true });

    // back to top
    const top = $(".to-top", ui);
    let shown = false;
    const onScroll = () => {
      const s = window.scrollY > window.innerHeight * 0.9;
      if (s !== shown) { shown = s; top.classList.toggle("is-visible", s); top.tabIndex = s ? 0 : -1; }
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
    top.addEventListener("click", () => {
      const instant = reduceMotion || root.classList.contains("a11y-still");
      window.scrollTo({ top: 0, behavior: instant ? "auto" : "smooth" });
      const logo = $(".nav-logo");
      if (logo) logo.focus({ preventScroll: true });
    });

    sync();
  })();

  /* ---------------------------------------------------------------------- */
  /* Wheel glide: mouse-wheel notches ease into place instead of jumping.    */
  /* Trackpads, touch, keyboard and scrollbars keep the browser's own feel.  */
  /* ---------------------------------------------------------------------- */
  (() => {
    if (reduceMotion) return;
    const TAU = 120; // ms: how long a notch keeps gliding (about 4 × TAU to settle)
    let target = null, pos = 0, raf = 0, last = 0, trackpadAt = -1e9;
    const maxY = () => doc.scrollHeight - window.innerHeight;
    const isWheelNotch = (e) => {
      if (e.deltaMode === 1) return true; // Firefox reports mouse wheels in lines
      if (e.deltaMode !== 0 || e.deltaX !== 0) return false;
      const w = e.wheelDeltaY; // Chrome/Safari: notches come in multiples of 120,
      return !!w && w % 120 === 0 && w !== -3 * e.deltaY; // trackpads report wheelDeltaY = -3 × deltaY
    };
    const innerScroller = (el) => {
      for (; el && el !== document.body && el !== doc; el = el.parentElement) {
        const oy = getComputedStyle(el).overflowY;
        if ((oy === "auto" || oy === "scroll") && el.scrollHeight > el.clientHeight + 1) return el;
      }
      return null;
    };
    const stop = () => { target = null; };
    const step = (now) => {
      if (target === null) { raf = 0; return; }
      const dt = Math.min(64, now - last);
      last = now;
      target = Math.min(target, maxY());
      const d = target - pos;
      pos = Math.abs(d) < 0.5 ? target : pos + d * (1 - Math.exp(-dt / TAU));
      window.scrollTo({ top: pos, behavior: "instant" });
      if (pos === target) { target = null; raf = 0; return; }
      raf = requestAnimationFrame(step);
    };
    window.addEventListener("wheel", (e) => {
      if (e.defaultPrevented || e.ctrlKey || doc.classList.contains("a11y-still") || document.body.classList.contains("menu-open")) return stop();
      if (!isWheelNotch(e)) { trackpadAt = e.timeStamp; return stop(); }
      if (e.timeStamp - trackpadAt < 400 || innerScroller(e.target) || $("dialog[open]")) return stop();
      e.preventDefault();
      if (target === null) pos = window.scrollY;
      const delta = e.deltaMode === 1 ? e.deltaY * 33 : e.deltaY;
      target = Math.max(0, Math.min(maxY(), (target === null ? pos : target) + delta));
      if (!raf) { last = performance.now(); raf = requestAnimationFrame(step); }
    }, { passive: false });
    ["keydown", "pointerdown", "touchstart"].forEach((t) => window.addEventListener(t, stop, { passive: true }));
  })();


  /* ---------------------------------------------------------------------- */
  /* Project heroes: the story drawn in light, step by step                */
  /* ([data-points="uld|insure|oeffy|pacata"])                              */
  /* ---------------------------------------------------------------------- */
  // Each step is a line drawing on a 1000×700 plane, rendered once as glass (a faint wide band, a soft
  // glow, a crisp line). A scan line wipes from one step to the next; the pointer tilts the plane,
  // shifts the front layer for depth and moves a light over the lines, and hovering holds the step.
  const pointRoots = $$("[data-points]");
  if (pointRoots.length) {
    const DW = 1000, DH = 700;
    const C = {
      w: "#e8eef7", dim: "#62758e", faint: "#3e4b5c", blue: "#5cc8ff", deep: "#2f8fe0", orange: "#ffa24c",
      green: "#45e0a0", violet: "#9a8cff", coral: "#ff6f61", yellow: "#ffcd57", skin: "#f3d6c3",
    };
    const TAU = Math.PI * 2;
    const pen = (g, c, w = 2.4, dash) => { g.strokeStyle = c; g.fillStyle = c; g.lineWidth = w; g.lineCap = "round"; g.lineJoin = "round"; g.setLineDash(dash || []); };
    const path = (g, pts, close) => { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); if (close) g.closePath(); };
    const line = (g, pts, close) => { path(g, pts, close); g.stroke(); };
    const fillA = (g, a) => { g.globalAlpha = a; g.fill(); g.globalAlpha = 1; };
    const rr = (g, x, y, w, h, r) => { g.beginPath(); if (g.roundRect) g.roundRect(x, y, w, h, r); else g.rect(x, y, w, h); };
    const box = (g, x, y, w, h, r, a = 0) => { rr(g, x, y, w, h, r); if (a) fillA(g, a); g.stroke(); };
    const ring = (g, x, y, r, a = 0) => { g.beginPath(); g.arc(x, y, r, 0, TAU); if (a) fillA(g, a); g.stroke(); };
    const dot = (g, x, y, r) => { g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); };
    const rows = (g, x, y, w, n, gap, seed = 3) => {
      let s = seed;
      for (let i = 0; i < n; i++) {
        s = (s * 9301 + 49297) % 233280;
        const f = i === n - 1 ? 0.42 : 0.7 + (s / 233280) * 0.3;
        line(g, [[x, y + i * gap], [x + w * f, y + i * gap]]);
      }
    };
    const at = (cx, cy, rot, s, [x, y]) => [cx + (x * Math.cos(rot) - y * Math.sin(rot)) * s, cy + (x * Math.sin(rot) + y * Math.cos(rot)) * s];
    const local = (g, cx, cy, rot = 0, s = 1) => { g.save(); g.translate(cx, cy); g.rotate(rot); g.scale(s, s); };
    const tick = (g, x, y, s = 1) => line(g, [[x - 8 * s, y], [x - 2 * s, y + 6 * s], [x + 9 * s, y - 7 * s]]);

    /* ---------- ARgus (damage checks) ---------- */
    const U = { TL: [200, 210], TR: [602, 210], SL: [602, 330], BR: [512, 536], BL: [200, 536], D: [130, -78] };
    const back = (p) => [p[0] + U.D[0], p[1] + U.D[1]];
    const uldFloor = (g) => {
      pen(g, C.faint, 1.6);
      for (const t of [-0.25, -0.55, -0.85]) line(g, [[120 + t * 130, 548 - t * 78], [780 + t * 130, 548 - t * 78]]);
      for (let x = 140; x <= 780; x += 160) line(g, [[x - 0.85 * 130, 548 + 0.85 * 78], [x, 548]]);
    };
    const uldBox = (g) => {
      const { TL, TR, SL, BR, BL } = U;
      pen(g, C.w, 2.6);
      path(g, [TL, TR, SL, BR, BL], true); fillA(g, 0.07); g.stroke();
      path(g, [TL, back(TL), back(TR), TR], true); fillA(g, 0.05); g.stroke();
      line(g, [back(TR), back(SL), back(BR), BR]);
      line(g, [SL, back(SL)]);
      // door, straps and the ID plate
      pen(g, C.dim, 1.8);
      line(g, [[222, 234], [492, 234], [492, 516], [222, 516]], true);
      for (const y of [304, 384, 464]) line(g, [[222, y], [492, y]]);
      line(g, [[357, 234], [357, 516]]);
      pen(g, C.w, 1.8);
      box(g, 236, 248, 92, 26, 3);
      rows(g, 246, 261, 70, 1, 0, 7);
    };
    const uldBrackets = (g) => {
      const { TL, TR, BR, BL } = U;
      pen(g, C.blue, 4.5);
      const L = (p, dx, dy) => line(g, [[p[0] + dx * 30, p[1]], p, [p[0], p[1] + dy * 30]]);
      L(TL, 1, 1); L(TR, -1, 1); L(BL, 1, -1); L(BR, -1, -1); L(back(TL), 1, 1); L(back(TR), -1, 1);
    };
    const uldDamage = (g, x, y) => {
      pen(g, C.orange, 2.6);
      line(g, [[x - 22, y - 10], [x - 8, y + 2], [x - 2, y - 8], [x + 10, y + 6], [x + 20, y - 2]]);
      ring(g, x, y, 30);
      pen(g, C.orange, 1.6, [2, 7]);
      ring(g, x, y, 46);
      pen(g, C.orange, 2.4);
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) line(g, [[x + dx * 52, y + dy * 52], [x + dx * 64, y + dy * 64]]);
    };
    const uldContainer = (g) => { uldFloor(g); uldBox(g); };

    /* ---------- inSURE ---------- */
    const paper = (g, cx, cy, rot, hl) => {
      local(g, cx, cy, rot);
      pen(g, C.dim, 2);
      box(g, -170, -222, 340, 444, 4);
      pen(g, C.w, 2.4);
      rr(g, -182, -234, 340, 444, 4); fillA(g, 0.06); g.stroke();
      g.translate(-12, -12);
      pen(g, C.w, 5); line(g, [[-140, -186], [30, -186]]);
      pen(g, C.dim, 2.2); line(g, [[-140, -160], [-40, -160]]);
      pen(g, C.w, 2);
      rows(g, -140, -124, 280, 5, 20, 11);
      pen(g, C.w, 3.2); line(g, [[-140, -6], [-60, -6]]);
      pen(g, C.w, 2);
      rows(g, -140, 22, 280, 2, 20, 5);
      if (hl) {
        pen(g, C.blue, 2.4); rr(g, -150, 50, 300, 48, 6); fillA(g, 0.22); g.stroke();
        rows(g, -140, 64, 270, 2, 20, 17);
      } else rows(g, -140, 62, 280, 2, 20, 17);
      pen(g, C.w, 2); rows(g, -140, 116, 280, 3, 20, 23);
      pen(g, C.dim, 2); line(g, [[-140, 196], [0, 196]]);
      pen(g, C.w, 2); line(g, [[-128, 188], [-112, 170], [-104, 190], [-90, 168], [-80, 186], [-60, 176]]);
      g.restore();
    };
    // A hand holding a phone from below; the screen content is drawn by `screen` in phone coordinates.
    const phoneInHand = (g, cx, cy, rot, screen) => {
      local(g, cx, cy, rot);
      // palm and wrist below the phone
      g.save(); g.beginPath(); g.rect(-220, 203, 440, 400); g.clip();
      path(g, [[-84, 196], [-70, 300], [-74, 520], [96, 520], [92, 300], [104, 120]], true);
      g.fillStyle = C.skin; fillA(g, 0.08); g.restore();
      pen(g, C.skin, 3);
      g.beginPath(); g.moveTo(-84, 202); g.bezierCurveTo(-78, 250, -62, 320, -72, 520); g.stroke();
      g.beginPath(); g.moveTo(104, 112); g.bezierCurveTo(122, 160, 122, 236, 98, 300); g.bezierCurveTo(86, 340, 84, 420, 90, 520); g.stroke();
      pen(g, C.skin, 1.6, [2, 6]);
      g.beginPath(); g.moveTo(-40, 252); g.bezierCurveTo(0, 266, 40, 266, 74, 244); g.stroke();
      // the phone
      pen(g, C.w, 2.8);
      rr(g, -100, -200, 200, 400, 30); fillA(g, 0.05); g.stroke();
      pen(g, C.dim, 1.8); box(g, -88, -188, 176, 376, 22);
      pen(g, C.w, 2); box(g, -22, -178, 44, 12, 6);
      screen(g);
      // fingers around the right edge, thumb over the left edge
      pen(g, C.skin, 3);
      for (const y of [-18, 20, 58, 96]) { g.beginPath(); g.arc(101, y, 16, -Math.PI / 2, Math.PI / 2); g.stroke(); }
      g.beginPath(); g.moveTo(-104, 200); g.bezierCurveTo(-114, 150, -126, 104, -114, 70);
      g.bezierCurveTo(-106, 50, -84, 50, -82, 74); g.bezierCurveTo(-80, 108, -86, 150, -84, 200); g.stroke();
      g.restore();
    };
    const screenText = (hl) => (g) => {
      pen(g, C.w, 2.2);
      rows(g, -66, -126, 132, 3, 26, 5);
      if (hl) { pen(g, C.blue, 2.6); rr(g, -74, -54, 148, 40, 8); fillA(g, 0.25); g.stroke(); line(g, [[-62, -34], [50, -34]]); }
      else { pen(g, C.w, 2.2); line(g, [[-66, -34], [40, -34]]); }
      pen(g, C.w, 2.2); rows(g, -66, 8, 132, 4, 26, 9);
    };
    const screenHelp = (g) => {
      pen(g, C.w, 2); box(g, -70, -150, 140, 96, 10, 0.06);
      pen(g, C.blue, 2.4); path(g, [[-12, -122], [18, -102], [-12, -82]], true); fillA(g, 0.6); g.stroke();
      pen(g, C.w, 2); rows(g, -66, -28, 132, 3, 22, 13);
      pen(g, C.blue, 2);
      for (let i = 0; i < 4; i++) ring(g, -54 + i * 36, 140, 13, 0.15);
    };
    const figure = (g, cx, top, s) => {
      const L = [[-12, 62], [-40, 70], [-60, 82], [-68, 112], [-74, 176], [-80, 236], [-84, 268], [-74, 270], [-66, 236], [-58, 176], [-52, 138], [-44, 138], [-44, 206], [-40, 276], [-38, 346], [-34, 396], [-18, 396], [-14, 346], [-8, 276], [0, 236]];
      const R = L.map(([x, y]) => [-x, y]).reverse();
      local(g, cx, top, 0, s);
      pen(g, C.blue, 2.6);
      ring(g, 0, 26, 26, 0.1);
      path(g, L.concat(R), true); fillA(g, 0.08); g.stroke();
      pen(g, C.blue, 1.6, [2, 6]); line(g, [[0, 70], [0, 230]]);
      pen(g, C.orange, 2.6); ring(g, -27, 306, 10, 0.4); ring(g, 0, 150, 12, 0.4);
      g.restore();
    };
    const iconRow = (g, x, y, gap) => {
      pen(g, C.w, 2.2);
      ring(g, x, y, 24, 0.05); ring(g, x - 3, y - 3, 9); line(g, [[x + 4, y + 4], [x + 11, y + 11]]);
      x += gap; ring(g, x, y, 24, 0.05); ring(g, x, y, 11); g.beginPath(); g.arc(x, y, 11, -Math.PI / 2, Math.PI / 2); g.fill();
      x += gap; ring(g, x, y, 24, 0.05); box(g, x - 5, y - 13, 10, 18, 5); g.beginPath(); g.arc(x, y, 10, 0, Math.PI); g.stroke(); line(g, [[x, y + 10], [x, y + 15]]);
      x += gap; ring(g, x, y, 24, 0.05); path(g, [[x - 12, y - 5], [x - 6, y - 5], [x + 1, y - 11], [x + 1, y + 11], [x - 6, y + 5], [x - 12, y + 5]], true); g.stroke();
      g.beginPath(); g.arc(x + 4, y, 8, -0.8, 0.8); g.stroke();
    };

    /* ---------- Öffy ---------- */
    const phone = (g, cx, cy, s, screen) => {
      local(g, cx, cy, 0, s);
      pen(g, C.w, 2.8 / s);
      rr(g, -100, -200, 200, 400, 32); fillA(g, 0.05); g.stroke();
      pen(g, C.dim, 1.8 / s); box(g, -88, -188, 176, 376, 24);
      pen(g, C.w, 2 / s); box(g, -22, -178, 44, 12, 6);
      if (screen) screen(g, s);
      g.restore();
    };
    const oeffyMark = (g, x, y, r) => {
      pen(g, C.w, r * 0.24);
      ring(g, x, y, r);
      g.lineWidth = 2; path(g, [[x - r * 0.3, y - r * 0.42], [x + r * 0.5, y], [x - r * 0.3, y + r * 0.42]], true); g.fill();
      dot(g, x - r * 0.42, y - r * 1.55, r * 0.2); dot(g, x + r * 0.42, y - r * 1.55, r * 0.2);
    };
    const icon = (g, kind, x, y, r, c) => {
      pen(g, c, 2.6);
      ring(g, x, y, r, 0.12);
      const k = r / 34;
      g.lineWidth = 2.4;
      if (kind === "audio") { g.beginPath(); g.arc(x, y + 4 * k, 16 * k, Math.PI, 0); g.stroke(); box(g, x - 19 * k, y + 2 * k, 8 * k, 14 * k, 3); box(g, x + 11 * k, y + 2 * k, 8 * k, 14 * k, 3); }
      if (kind === "social") { rr(g, x - 17 * k, y - 13 * k, 34 * k, 22 * k, 8); g.stroke(); line(g, [[x - 6 * k, y + 9 * k], [x - 10 * k, y + 17 * k], [x + 2 * k, y + 9 * k]]); }
      if (kind === "video") { box(g, x - 18 * k, y - 13 * k, 36 * k, 26 * k, 6); path(g, [[x - 5 * k, y - 7 * k], [x + 8 * k, y], [x - 5 * k, y + 7 * k]], true); g.fill(); }
      if (kind === "sport") { ring(g, x, y, 15 * k); line(g, [[x - 15 * k, y], [x + 15 * k, y]]); g.beginPath(); g.ellipse(x, y, 6 * k, 15 * k, 0, 0, TAU); g.stroke(); }
      if (kind === "world") { g.beginPath(); g.arc(x, y - 4 * k, 12 * k, Math.PI * 0.85, Math.PI * 2.15); g.lineTo(x, y + 16 * k); g.closePath(); g.stroke(); ring(g, x, y - 4 * k, 4 * k); }
      if (kind === "games") { rr(g, x - 19 * k, y - 10 * k, 38 * k, 20 * k, 10); g.stroke(); line(g, [[x - 11 * k, y], [x - 3 * k, y]]); line(g, [[x - 7 * k, y - 4 * k], [x - 7 * k, y + 4 * k]]); dot(g, x + 8 * k, y - 2 * k, 2.4); dot(g, x + 13 * k, y + 3 * k, 2.4); }
      if (kind === "science") { for (const a of [0, Math.PI / 3, -Math.PI / 3]) { g.beginPath(); g.ellipse(x, y, 17 * k, 6 * k, a, 0, TAU); g.stroke(); } dot(g, x, y, 3); }
    };
    const SERVICES = [["audio", "Audio", C.green], ["social", "Social", C.coral], ["video", "Video", C.blue], ["sport", "Sport", C.yellow], ["world", "World", C.green], ["games", "Games", C.violet], ["science", "Science", C.blue]];
    const servicePos = (i) => { const a = -Math.PI / 2 + (i / 7) * TAU; return [500 + 372 * Math.cos(a), 350 + 238 * Math.sin(a)]; };
    const person = (g, x, y, s) => {
      pen(g, C.w, 2.4);
      ring(g, x, y, 30 * s, 0.08);
      g.beginPath(); g.moveTo(x - 70 * s, y + 130 * s); g.bezierCurveTo(x - 68 * s, y + 60 * s, x - 40 * s, y + 38 * s, x, y + 38 * s);
      g.bezierCurveTo(x + 40 * s, y + 38 * s, x + 68 * s, y + 60 * s, x + 70 * s, y + 130 * s); g.stroke();
    };

    /* ---------- Pacata (reading on the move) ---------- */
    const tr = (en, de) => (doc.lang === "de" ? de : en);
    // the ride as two slow signals, shared by the vehicle and the phone
    const sway = (t) => Math.sin(t * 0.9) * 0.7 + Math.sin(t * 2.3) * 0.3;
    const roll = (t) => Math.sin(t * 1.1) * 0.09;
    // a passenger seen from the side, seated, looking down at a phone; origin at the hip
    const passenger = (g, x, y, s) => {
      const k = 0.8 / s;
      local(g, x, y, 0, s);
      pen(g, C.dim, 2.2 * k); line(g, [[-46, -170], [-38, 30], [104, 30]]);
      pen(g, C.w, 2.6 * k);
      path(g, [[-24, -4], [98, -14], [112, 2], [108, 98], [134, 104], [134, 118], [90, 118], [88, 22], [-18, 26]], true); fillA(g, 0.07); g.stroke();
      path(g, [[6, -148], [-18, -120], [-26, -60], [-24, -4], [34, -4], [44, -60], [40, -118], [30, -146]], true); fillA(g, 0.08); g.stroke();
      ring(g, 30, -176, 25, 0.08);
      path(g, [[6, -122], [22, -56], [36, -50], [86, -96], [78, -106], [32, -70], [28, -124]], true); fillA(g, 0.08); g.stroke();
      local(g, 88, -116, -0.5); pen(g, C.w, 2.4 * k); box(g, -11, -20, 22, 40, 5, 0.12); pen(g, C.orange, 2); dot(g, -5, -9, 3); dot(g, -5, 7, 3); g.restore();
      pen(g, C.dim, 1.6 * k, [2 * k, 6 * k]); line(g, [[50, -166], [80, -130]]);
      g.restore();
    };
    const clipTo = (g, pts) => { g.save(); path(g, pts, true); g.clip(); };
    const PH = { x: 800, y: 340, s: 0.72, rot: 0.05 };
    const onPhone = (g, fn) => { local(g, PH.x, PH.y, 0, PH.s); local(g, 0, 0, PH.rot); fn(g); g.restore(); g.restore(); };
    const article = (g) => {
      pen(g, C.w, 2); box(g, -62, -150, 124, 66, 8, 0.06);
      pen(g, C.dim, 1.8); line(g, [[-62, -104], [-30, -130], [-6, -112], [20, -138], [62, -108]]);
      pen(g, C.w, 4.5); line(g, [[-58, -62], [40, -62]]);
      pen(g, C.w, 2); rows(g, -58, -30, 116, 7, 24, 41);
    };
    const bigPhone = (g) => { local(g, PH.x, PH.y, 0, PH.s); phoneInHand(g, 0, 0, PH.rot, article); g.restore(); };
    // the dashed glance from the passenger's phone to the close-up
    const glance = (g, x, y) => { pen(g, C.blue, 1.4, [2, 9]); line(g, [[x, y], [PH.x - 84, PH.y - 60]]); };
    const pacataTop = (x, y) => (g) => { glance(g, x, y); bigPhone(g); };

    // car: side view, the passenger on the back seat
    const CAR_WIN = [[262, 372], [350, 370], [350, 428], [214, 428]];
    const car = (g) => {
      pen(g, C.faint, 1.8); line(g, [[30, 572], [700, 572]]);
      pen(g, C.w, 2.8);
      g.beginPath(); g.moveTo(70, 524); g.lineTo(66, 470); g.lineTo(84, 440); g.lineTo(190, 430); g.lineTo(250, 360); g.lineTo(440, 356);
      g.lineTo(520, 428); g.lineTo(640, 446); g.lineTo(662, 476); g.lineTo(660, 524); g.lineTo(586, 524);
      g.arc(530, 528, 56, 0, Math.PI, true); g.lineTo(246, 524); g.arc(190, 528, 56, 0, Math.PI, true); g.closePath(); fillA(g, 0.06); g.stroke();
      pen(g, C.w, 2.4); ring(g, 190, 528, 42, 0.06); ring(g, 530, 528, 42, 0.06);
      pen(g, C.dim, 2); ring(g, 190, 528, 14); ring(g, 530, 528, 14);
      line(g, CAR_WIN, true); line(g, [[364, 370], [434, 370], [500, 426], [364, 426]], true);
      line(g, [[356, 366], [356, 516]]); line(g, [[214, 440], [214, 516]]); line(g, [[506, 440], [506, 470]]);
      pen(g, C.w, 2); line(g, [[372, 448], [398, 448]]); line(g, [[268, 448], [294, 448]]);
      pen(g, C.yellow, 2.4); box(g, 630, 454, 22, 12, 4, 0.3);
      clipTo(g, CAR_WIN); passenger(g, 292, 468, 0.46); g.restore();
    };
    const carBack = (g, t) => {
      pen(g, C.dim, 2.2);
      for (let i = 0; i < 8; i++) { const x = 30 + (((i * 90 - t * 320) % 720) + 720) % 720; if (x < 680) line(g, [[x, 600], [Math.min(700, x + 44), 600]]); }
      pen(g, C.faint, 1.6);
      for (const [y, k] of [[452, 0], [482, 1], [506, 2]]) { const f = 0.5 + 0.5 * Math.sin(t * 6 + k * 2); line(g, [[54 - 30 * f, y], [54 - 30 * f - 28, y]]); }
    };
    const dotsFront = (g, t) => onPhone(g, (p) => {
      const dx = sway(t) * 7, off = (t * 70) % 32;
      pen(p, C.orange, 2);
      for (const sx of [-76, 76]) for (let y = -176 + off; y < 176; y += 32) dot(p, sx + dx, y, 4.2);
    });

    // train: one carriage, the passenger at a window
    const TRAIN_WIN = [[342, 284], [442, 284], [442, 390], [342, 390]];
    const train = (g) => {
      pen(g, C.w, 2.6); line(g, [[20, 540], [700, 540]]);
      pen(g, C.w, 2.8); box(g, 50, 250, 600, 250, 26, 0.06);
      pen(g, C.dim, 2); line(g, [[50, 420], [650, 420]]); line(g, [[50, 432], [650, 432]]);
      line(g, [[280, 250], [300, 222], [360, 222], [390, 250]]); line(g, [[300, 222], [330, 196], [370, 196]]);
      pen(g, C.w, 2.2);
      for (const x of [90, 216, 342, 468]) box(g, x, 284, 100, 106, 12);
      pen(g, C.dim, 2.2); box(g, 596, 280, 34, 140, 6);
      pen(g, C.w, 2.4);
      for (const bx of [150, 550]) { box(g, bx - 56, 500, 112, 14, 4); ring(g, bx - 30, 524, 16, 0.06); ring(g, bx + 30, 524, 16, 0.06); }
      clipTo(g, TRAIN_WIN); passenger(g, 368, 386, 0.48); g.restore();
    };
    const trainBack = (g, t) => {
      pen(g, C.faint, 2);
      for (let i = 0; i < 17; i++) { const x = 30 + (((i * 40 - t * 460) % 680) + 680) % 680; line(g, [[x, 546], [x - 8, 560]]); }
    };
    const bubblesFront = (g, t) => onPhone(g, (p) => {
      const off = (t * 34) % 64, dy = sway(t) * 10;
      pen(p, C.orange, 2);
      for (const sx of [-1, 1]) for (let k = 0, y = -190 + off; y < 180; y += 64, k++) {
        const r = 7 + ((k * 5 + (sx > 0 ? 3 : 0)) % 5);
        ring(p, sx * (72 - (k % 2) * 6), y + dy, r, 0.22);
      }
    });

    // ship: a ferry, the passenger on a bench on deck
    const ship = (g) => {
      pen(g, C.w, 2.8); path(g, [[40, 440], [660, 440], [620, 530], [90, 530]], true); fillA(g, 0.07); g.stroke();
      pen(g, C.w, 2.4); box(g, 190, 330, 330, 110, 8, 0.05); box(g, 280, 270, 150, 60, 6, 0.05);
      line(g, [[310, 270], [318, 222], [352, 222], [358, 270]]);
      pen(g, C.dim, 2);
      for (let x = 214; x < 500; x += 48) box(g, x, 352, 30, 26, 4);
      for (let x = 296; x < 420; x += 40) box(g, x, 286, 26, 22, 4);
      for (let x = 160; x < 600; x += 74) ring(g, x, 482, 9);
      line(g, [[40, 440], [40, 404]]); line(g, [[620, 440], [620, 404]]); line(g, [[530, 404], [660, 404]]);
      passenger(g, 98, 380, 0.5);
    };
    const shipBack = (g, t) => {
      for (let k = 0; k < 3; k++) {
        pen(g, k ? C.dim : C.blue, k ? 1.8 : 2.2);
        g.beginPath();
        for (let x = 20; x <= 690; x += 10) { const y = 528 + k * 26 + Math.sin(x * 0.028 + t * (1.5 + k * 0.4) + k * 1.7) * (6 - k); if (x === 20) g.moveTo(x, y); else g.lineTo(x, y); }
        g.stroke();
      }
    };
    const frameFront = (g, t) => onPhone(g, (p) => {
      local(p, 0, 0, -roll(t) * 2.2); pen(p, C.orange, 3); box(p, -76, -170, 152, 340, 18); g.restore();
    });

    // plane: a cutaway at the window seat
    const PLANE_WIN = [[344, 300], [470, 300], [470, 424], [344, 424]];
    const plane = (g) => {
      pen(g, C.w, 2.8);
      path(g, [[80, 286], [600, 286], [664, 300], [700, 330], [706, 360], [694, 390], [640, 424], [80, 434], [44, 404], [40, 316]], true); fillA(g, 0.06); g.stroke();
      path(g, [[62, 286], [24, 176], [80, 176], [150, 286]], true); fillA(g, 0.05); g.stroke();
      path(g, [[296, 432], [436, 434], [334, 530], [270, 530]], true); fillA(g, 0.05); g.stroke();
      pen(g, C.w, 2.2); box(g, 296, 478, 70, 30, 14, 0.06);
      pen(g, C.dim, 2); line(g, [[642, 306], [680, 318], [694, 336]]);
      for (let x = 166; x < 640; x += 34) if (x < 330 || x > 484) { g.beginPath(); g.ellipse(x, 340, 8, 11, 0, 0, TAU); g.stroke(); }
      pen(g, C.dim, 1.8, [4, 6]); box(g, 344, 300, 126, 124, 14);
      clipTo(g, PLANE_WIN); passenger(g, 382, 414, 0.48); g.restore();
    };
    const cloud = (g, x, y, s) => {
      g.beginPath(); g.moveTo(x - 46 * s, y);
      g.arc(x - 24 * s, y, 22 * s, Math.PI, Math.PI * 1.75); g.arc(x + 4 * s, y - 8 * s, 26 * s, Math.PI * 1.2, Math.PI * 1.9); g.arc(x + 30 * s, y, 18 * s, Math.PI * 1.3, 0);
      g.closePath(); g.stroke();
    };
    const planeBack = (g, t) => {
      g.save(); g.beginPath(); g.rect(0, 0, 700, 700); g.clip();
      for (const [x0, y, s, v] of [[200, 160, 1, 60], [620, 220, 0.7, 40], [120, 590, 0.9, 90], [520, 630, 1.2, 110]]) {
        pen(g, s > 0.9 ? C.dim : C.faint, 2);
        cloud(g, ((((x0 - t * v) % 900) + 900) % 900) - 100, y, s);
      }
      g.restore();
    };
    const breathFront = (g, t) => onPhone(g, (p) => {
      const b = 0.5 - 0.5 * Math.cos((t * TAU) / 5);
      pen(p, C.orange, 2.4); ring(p, 0, 148, 12 + 12 * b, 0.25);
      pen(p, C.orange, 1.4, [2, 5]); ring(p, 0, 148, 26);
    });

    // Each step has a base drawing and an optional front layer (`top`), which floats closer to the viewer.
    // `back` and `front` draw what moves during a step (road, waves, the mode on the phone) on every frame.
    const SCENES = {
      pacata: [
        {
          notes: [[300, 352, tr("Car · back seat", "Auto · Rückbank"), 0, -60], [800, 182, tr("Edge dots follow every curve", "Randpunkte folgen jeder Kurve"), 0, -24]],
          draw: car, top: pacataTop(332, 414), back: carBack, front: dotsFront,
        },
        {
          notes: [[392, 284, tr("Train · 160 km/h", "Zug · 160 km/h"), 0, -110], [800, 182, tr("Bubbles at the edge", "Blasen am Rand"), 0, -24]],
          draw: train, top: pacataTop(410, 330), back: trainBack, front: bubblesFront,
        },
        {
          notes: [[110, 278, tr("Ferry · on deck", "Fähre · an Deck"), 0, -60], [800, 182, tr("A frame that follows gravity", "Ein Rahmen folgt der Schwerkraft"), 0, -24]],
          draw: ship, top: pacataTop(142, 322), back: shipBack, front: frameFront,
        },
        {
          notes: [[407, 300, tr("Plane · window seat", "Flugzeug · Fensterplatz"), 0, -60], [800, 182, tr("Slow belly breathing", "Langsame Bauchatmung"), 0, -24]],
          draw: plane, top: pacataTop(424, 358), back: planeBack, front: breathFront,
        },
      ],
      uld: [
        { notes: [[256, 248, "Container · AKE 31207", 0, -150]], draw: uldContainer },
        { notes: [[732, 132, "Corner guards 4/4", 40, -34]], draw: uldContainer, top: uldBrackets },
        {
          notes: [[420, 430, "Dent · 21 × 17 cm", -150, 150]],
          draw: uldContainer,
          top: (g) => {
            uldDamage(g, 420, 430);
            pen(g, C.dim, 1.8, [2, 7]); line(g, [[470, 420], [720, 372]]);
            pen(g, C.w, 2.2); box(g, 720, 300, 236, 168, 14, 0.06);
            pen(g, C.orange, 4); line(g, [[744, 330], [860, 330]]);
            pen(g, C.w, 2); rows(g, 744, 362, 184, 3, 22, 29);
            pen(g, C.orange, 2.2); box(g, 744, 426, 104, 26, 6, 0.2);
          },
        },
        {
          notes: [[710, 580, "Report saved · 3 photos", 0, 34]],
          draw: (g) => {
            local(g, -34, 170, 0, 0.62); uldContainer(g); g.restore();
            pen(g, C.green, 3); ring(g, 300, 214, 34, 0.15); tick(g, 300, 214, 1.6);
          },
          top: (g) => {
            pen(g, C.w, 2.4); box(g, 500, 118, 420, 462, 18, 0.05);
            pen(g, C.w, 4.5); line(g, [[528, 156], [700, 156]]);
            for (let i = 0; i < 6; i++) {
              const y = 214 + i * 56, warn = i === 3;
              pen(g, warn ? C.orange : C.green, 2.4); box(g, 528, y - 15, 30, 30, 7, 0.15);
              if (warn) { line(g, [[543, y - 7], [543, y + 2]]); dot(g, 543, y + 8, 2.4); } else tick(g, 543, y, 1);
              pen(g, C.w, 2); line(g, [[576, y], [576 + 170 + ((i * 47) % 90), y]]);
            }
            pen(g, C.blue, 2.4); box(g, 528, 532, 150, 32, 8, 0.25);
          },
        },
      ],
      insure: [
        { notes: [[300, 160, "Clause 4 · 18 pages", -44, -48]], draw: (g) => paper(g, 470, 370, -0.08) },
        {
          notes: [[676, 352, "Clause 4 found", 110, -60]],
          draw: (g) => paper(g, 400, 390, -0.12, true),
          top: (g) => phoneInHand(g, 600, 380, 0.08, screenText(true)),
        },
        {
          notes: [[574, 46, "Which conditions to declare", -80, -14], [590, 112, "Back", 110, -10], [575, 205, "Knee", 110, 12]],
          draw: (g) => paper(g, 400, 450, -0.12),
          top: (g) => {
            phoneInHand(g, 590, 510, 0.06, screenText(false));
            const [ax, ay] = at(590, 510, 0.06, 1, [-80, -186]), [bx, by] = at(590, 510, 0.06, 1, [80, -186]);
            pen(g, C.blue, 1.4, [2, 9]); line(g, [[ax, ay], [540, 262]]); line(g, [[bx, by], [640, 262]]);
            figure(g, 590, 20, 0.6);
          },
        },
        {
          notes: [[837, 140, "Explained in plain language", 0, -30], [822, 434, "Zoom · Contrast · Read aloud", 0, 30]],
          draw: (g) => paper(g, 400, 410, -0.12),
          top: (g) => {
            phoneInHand(g, 560, 400, 0.05, screenHelp);
            pen(g, C.w, 2.4);
            rr(g, 712, 140, 250, 172, 18); fillA(g, 0.06); g.stroke();
            line(g, [[730, 312], [700, 344], [762, 312]]);
            pen(g, C.w, 2); rows(g, 736, 178, 200, 4, 30, 31);
            iconRow(g, 714, 410, 72);
          },
        },
      ],
      oeffy: [
        {
          notes: [[586, 160, "One profile · every device", 80, -36]],
          draw: (g) => phone(g, 500, 350, 1, (p) => {
            pen(p, C.dim, 2); box(p, -66, 104, 132, 30, 15); box(p, -66, 146, 132, 30, 15);
            pen(p, C.blue, 2); ring(p, 58, -146, 12, 0.3);
          }),
          top: (g) => {
            local(g, 500, 350);
            oeffyMark(g, -40, 10, 28);
            g.font = "700 48px Geist, system-ui, sans-serif"; g.fillStyle = C.w; g.fillText("ffy", -6, 28);
            g.restore();
          },
        },
        {
          notes: SERVICES.map((s, i) => { const [x, y] = servicePos(i); return [x, y + 34, s[1], 0, 22]; }),
          draw: (g) => {
            SERVICES.forEach((s, i) => {
              const [x, y] = servicePos(i);
              const d = Math.hypot(x - 500, y - 350), ux = (x - 500) / d, uy = (y - 350) / d;
              pen(g, C.faint, 1.6, [2, 8]); line(g, [[500 + ux * 140, 350 + uy * 150], [x - ux * 42, y - uy * 42]]);
            });
            phone(g, 500, 350, 0.62, (p) => oeffyMark(p, 0, 20, 40));
          },
          top: (g) => SERVICES.forEach((s, i) => { const [x, y] = servicePos(i); icon(g, s[0], x, y, 34, s[2]); }),
        },
        {
          notes: [[132, 428, "07:00 Morning mix", 0, 104], [249, 242, "08:10 News", -60, -36], [500, 150, "15:30 AR walk", 0, -36], [751, 242, "17:00 Co-op game", 60, -36], [868, 428, "20:15 Quiz night", 0, 104]],
          draw: (g) => {
            pen(g, C.faint, 1.8); line(g, [[90, 520], [910, 520]]);
            pen(g, C.dim, 2, [2, 9]); g.beginPath(); g.ellipse(500, 520, 380, 370, 0, Math.PI, TAU); g.stroke();
            phone(g, 500, 610, 0.36);
          },
          top: (g) => {
            const stops = [1.08, 1.27, 1.5, 1.73, 1.92].map((t) => [500 + 380 * Math.cos(t * Math.PI), 520 + 370 * Math.sin(t * Math.PI)]);
            stops.slice(1, 4).forEach(([x, y], i) => { pen(g, [C.coral, C.green, C.violet][i], 2.6); ring(g, x, y, 13, 0.5); });
            const [sx, sy] = stops[0], [mx, my] = stops[4];
            pen(g, C.yellow, 2.6); ring(g, sx, sy, 16, 0.3);
            for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; line(g, [[sx + Math.cos(a) * 24, sy + Math.sin(a) * 24], [sx + Math.cos(a) * 33, sy + Math.sin(a) * 33]]); }
            pen(g, C.blue, 2.6); g.beginPath(); g.arc(mx, my, 20, 0.5 * Math.PI, 1.5 * Math.PI, false); g.arc(mx - 9, my, 15, 1.5 * Math.PI, 0.5 * Math.PI, true); g.closePath(); fillA(g, 0.3); g.stroke();
          },
        },
        {
          notes: [[500, 110, "Quiz night · 4 players", 0, -30], [301, 590, "Phones are the buzzers", 0, 84]],
          draw: (g) => {
            pen(g, C.w, 2.6); box(g, 250, 110, 500, 300, 14, 0.05);
            line(g, [[440, 410], [420, 446], [580, 446], [560, 410]]);
            pen(g, C.w, 3.5); line(g, [[296, 160], [560, 160]]);
            [[296, 200, C.blue], [506, 200, C.coral], [296, 290, C.green], [506, 290, C.yellow]].forEach(([x, y, c]) => { pen(g, c, 2.4); box(g, x, y, 196, 70, 10, 0.12); });
            pen(g, C.w, 2.4); ring(g, 700, 156, 20); line(g, [[700, 156], [700, 144]]);
          },
          top: (g) => {
            [[330, 520, 0.9], [450, 500, 1], [570, 506, 0.95], [690, 524, 0.85]].forEach(([x, y, s]) => person(g, x, y, s));
            pen(g, C.blue, 2.2); box(g, 290, 548, 22, 40, 5, 0.3);
          },
        },
      ],
    };

    pointRoots.forEach((root) => {
      const stages = SCENES[root.getAttribute("data-points")];
      const stageEl = $(".pscene-stage", root), canvas = $(".pscene-canvas", root);
      if (!stages || !canvas || !stageEl) return;
      const ctx = canvas.getContext("2d");
      const steps = $$(".pscene-steps button", root);
      const bars = steps.map((b) => $("i", b));
      const isStill = () => reduceMotion || doc.classList.contains("a11y-still");

      // Each layer is drawn once into its own canvas, as glass: a wide faint band, a soft glow and a crisp line.
      let W = 0, H = 0, DPR = 1, sc = 1, ox = 0, oy = 0, cache = [], sheenCv = null;
      const blank = () => { const c = document.createElement("canvas"); c.width = canvas.width; c.height = canvas.height; return c; };
      const widen = (g, m) => new Proxy(g, {
        get: (t, k) => { const v = t[k]; return typeof v === "function" ? v.bind(t) : v; },
        set: (t, k, v) => { t[k] = k === "lineWidth" ? v * m : v; return true; },
      });
      const glass = (fn) => {
        if (!fn) return null;
        const m = [DPR * sc, 0, 0, DPR * sc, DPR * ox, DPR * oy];
        const line1 = blank(), band = blank(), out = blank();
        const a = line1.getContext("2d"); a.setTransform(...m); fn(a);
        const b = band.getContext("2d"); b.setTransform(...m); fn(widen(b, 4.5));
        const o = out.getContext("2d");
        o.globalAlpha = 0.12; o.drawImage(band, 0, 0);
        o.globalCompositeOperation = "lighter";
        if (typeof o.filter === "string") { o.globalAlpha = 0.65; o.filter = `blur(${Math.round(6 * DPR)}px)`; o.drawImage(line1, 0, 0); o.filter = "none"; }
        else { o.globalAlpha = 0.5; o.shadowColor = "rgba(120,200,255,0.8)"; o.shadowBlur = 10 * DPR; o.drawImage(line1, 0, 0); o.shadowBlur = 0; o.shadowColor = "transparent"; }
        o.globalAlpha = 1; o.drawImage(line1, 0, 0);
        return out;
      };
      // the front layer's silhouette, at half size, cuts the base away so front objects hide what is behind
      const solid = (g) => new Proxy(g, {
        get: (t, k) => { const v = t[k]; return typeof v === "function" ? v.bind(t) : v; },
        set: (t, k, v) => { if (k === "globalAlpha") return true; t[k] = k === "lineWidth" ? v * 2 : k === "strokeStyle" || k === "fillStyle" ? "#000" : v; return true; },
      });
      const silhouette = (fn) => {
        if (!fn) return null;
        const c = document.createElement("canvas"); c.width = Math.ceil(canvas.width / 2); c.height = Math.ceil(canvas.height / 2);
        const g = c.getContext("2d"); g.setTransform(DPR * sc / 2, 0, 0, DPR * sc / 2, DPR * ox / 2, DPR * oy / 2);
        fn(solid(g));
        return c;
      };
      const layers = (i) => {
        if (!cache[i]) {
          cache[i] = [glass(stages[i].draw), glass(stages[i].top), silhouette(stages[i].top)];
          // keep only the steps on screen or next in line
          const keep = [i, cur, from, (cur + 1) % stages.length];
          cache.forEach((_, k) => { if (!keep.includes(k)) delete cache[k]; });
        }
        return cache[i];
      };
      const resize = () => {
        const r = canvas.getBoundingClientRect();
        if (!r.width) return;
        W = r.width; H = r.height;
        DPR = Math.min(window.devicePixelRatio || 1, 1.5);
        canvas.width = Math.round(W * DPR); canvas.height = Math.round(H * DPR);
        sc = Math.min(W / DW, H / DH); ox = (W - DW * sc) / 2; oy = (H - DH * sc) / 2;
        cache = []; sheenCv = blank();
      };

      // a little dust, as in the landing page hero
      const dust = Array.from({ length: window.innerWidth < 760 ? 14 : 30 }, () => ({ x: Math.random() * DW, y: Math.random() * DH, z: Math.random(), ph: Math.random() * TAU }));

      const HOLD = 2.4, MOVE = 0.85;
      let cur = 0, from = -1, tMove = 0, tHold = 0, time = 0, last = 0, raf = 0, visible = false;
      let ptr = null, hover = false, px = 0, py = 0, lift = 0;
      const mark = (i) => {
        steps.forEach((b, k) => { b.classList.toggle("is-active", k === i); if (k === i) b.setAttribute("aria-current", "step"); else b.removeAttribute("aria-current"); });
        bars.forEach((b, k) => { if (b) b.style.transform = `scaleX(${k < i ? 1 : 0})`; });
      };
      const go = (i) => {
        if (i === cur && tMove >= MOVE) return;
        from = cur; cur = i; tMove = isStill() ? MOVE : 0; tHold = 0;
        mark(i); wake();
      };
      steps.forEach((b, k) => b.addEventListener("click", () => go(k)));
      // a click on the drawing moves on a step, except where the whole block is a link (landing page)
      if (!root.closest("a")) stageEl.addEventListener("click", () => go((cur + 1) % stages.length));

      const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
      const put = (img, dx, dy, alpha) => { if (!img) return; ctx.globalAlpha = alpha; ctx.drawImage(img, dx * DPR, dy * DPR); };
      // offsets in CSS px: the base moves a little with the pointer, the front layer more, and lifts on hover
      const offs = () => ({ bx: px * 5, by: py * 3, tx: px * 16, ty: py * 10 - lift * 10 });
      // what moves within a step (Pacata: road, waves, the mode on the phone) is drawn on every frame,
      // as a lighter version of the glass: a wide faint band, a glow and the line itself
      const tinted = (g, w, a) => new Proxy(g, {
        get: (t, k) => { const v = t[k]; return typeof v === "function" ? v.bind(t) : v; },
        set: (t, k, v) => { t[k] = k === "lineWidth" ? v * w : k === "globalAlpha" ? v * a : v; return true; },
      });
      const live = (fn, dx, dy) => {
        if (!fn) return;
        ctx.save();
        ctx.setTransform(DPR * sc, 0, 0, DPR * sc, DPR * (ox + dx), DPR * (oy + dy));
        ctx.globalCompositeOperation = "lighter";
        for (const [w, a] of [[4.5, 0.12], [2.2, 0.3], [1, 1]]) { ctx.globalAlpha = a; fn(tinted(ctx, w, a), time); }
        ctx.restore();
      };
      const drawStep = (i, o) => {
        const [base, top, mask] = layers(i);
        ctx.globalCompositeOperation = "lighter";
        put(base, o.bx, o.by, 1);
        live(stages[i].back, o.bx, o.by);
        if (mask) { ctx.globalCompositeOperation = "destination-out"; ctx.globalAlpha = 0.92; ctx.drawImage(mask, o.tx * DPR, o.ty * DPR, mask.width * 2, mask.height * 2); }
        ctx.globalCompositeOperation = "lighter";
        put(top, o.tx, o.ty, 1);
        live(stages[i].front, o.tx, o.ty);
      };
      // a band of light runs over the lines; on hover it follows the pointer instead
      const shine = (img, dx, dy, mask, mx = 0, my = 0) => {
        if (!img) return;
        const s = sheenCv.getContext("2d");
        s.globalCompositeOperation = "copy"; s.globalAlpha = 1; s.drawImage(img, 0, 0);
        s.globalCompositeOperation = "source-atop";
        let g;
        if (hover && ptr) {
          const x = ptr[0] * DPR - dx * DPR, y = ptr[1] * DPR - dy * DPR;
          g = s.createRadialGradient(x, y, 0, x, y, 170 * DPR);
          g.addColorStop(0, "rgba(255,255,255,0.95)"); g.addColorStop(1, "rgba(255,255,255,0)");
        } else {
          const w = sheenCv.width, x = (((time * 0.11) % 1.5) - 0.25) * w;
          g = s.createLinearGradient(x - 140 * DPR, 0, x + 140 * DPR, sheenCv.height * 0.35);
          g.addColorStop(0, "rgba(255,255,255,0)"); g.addColorStop(0.5, "rgba(255,255,255,0.85)"); g.addColorStop(1, "rgba(255,255,255,0)");
        }
        s.fillStyle = g; s.fillRect(0, 0, sheenCv.width, sheenCv.height);
        if (mask) { s.globalCompositeOperation = "destination-out"; s.drawImage(mask, (mx - dx) * DPR, (my - dy) * DPR, mask.width * 2, mask.height * 2); }
        ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = 0.7; ctx.drawImage(sheenCv, dx * DPR, dy * DPR);
      };

      const draw = () => {
        if (!W) return;
        const still = isStill(), o = offs(), cw = canvas.width, ch = canvas.height;
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.globalCompositeOperation = "source-over"; ctx.globalAlpha = 1;
        ctx.clearRect(0, 0, cw, ch);
        // dust
        ctx.globalCompositeOperation = "lighter";
        for (const d of dust) {
          const x = (ox + d.x * sc + px * 24 * d.z) * DPR, y = (oy + ((d.y - time * 6 * (0.4 + d.z)) % DH + DH) % DH * sc + py * 14 * d.z) * DPR;
          ctx.globalAlpha = (0.18 + 0.22 * Math.sin(time * 1.2 + d.ph) ** 2) * (still ? 0.6 : 1);
          ctx.fillStyle = "#cfe2f5"; ctx.fillRect(x, y, (1 + d.z) * DPR, (1 + d.z) * DPR);
        }
        const moveT = still ? 1 : tMove / MOVE;
        if (moveT < 1) {
          // the next step is scanned in from the left, the previous one is scanned away
          const k = ease(moveT), edge = (-0.04 + 1.08 * k) * cw;
          if (from >= 0) { ctx.save(); ctx.beginPath(); ctx.rect(edge, 0, cw - edge, ch); ctx.clip(); drawStep(from, o); ctx.restore(); }
          ctx.save(); ctx.beginPath(); ctx.rect(0, 0, Math.max(0, edge), ch); ctx.clip(); drawStep(cur, o); ctx.restore();
          ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = 1;
          const y0 = (oy + 30 * sc) * DPR, y1 = (oy + (DH - 30) * sc) * DPR;
          const trail = ctx.createLinearGradient(edge - 90 * DPR, 0, edge, 0);
          trail.addColorStop(0, "rgba(92,200,255,0)"); trail.addColorStop(1, "rgba(92,200,255,0.07)");
          ctx.fillStyle = trail; ctx.fillRect(edge - 90 * DPR, y0, 90 * DPR, y1 - y0);
          const beam = ctx.createLinearGradient(0, y0, 0, y1);
          beam.addColorStop(0, "rgba(160,225,255,0)"); beam.addColorStop(0.5, "rgba(160,225,255,0.9)"); beam.addColorStop(1, "rgba(160,225,255,0)");
          ctx.fillStyle = beam; ctx.fillRect(edge - DPR, y0, 1.5 * DPR, y1 - y0);
        } else {
          drawStep(cur, o);
          if (!still) { const [base, top, mask] = layers(cur); shine(base, o.bx, o.by, mask, o.tx, o.ty); shine(top, o.tx, o.ty); }
        }
        // labels with a leader line, once the step has settled; they move with the front layer
        const st = stages[cur];
        const na = still ? 1 : moveT < 1 ? 0 : Math.min(1, tHold / 0.3);
        if (na > 0 && st.notes && W >= 520) {
          ctx.setTransform(DPR, 0, 0, DPR, o.tx * DPR, o.ty * DPR);
          ctx.globalCompositeOperation = "source-over";
          const fs = Math.max(9.5, Math.min(12.5, 11 * sc + 3));
          ctx.font = `500 ${fs}px "Geist Mono", ui-monospace, Menlo, monospace`;
          if ("letterSpacing" in ctx) ctx.letterSpacing = "0.06em";
          for (const [x, y, text, dx, dy] of st.notes) {
            const x0 = ox + x * sc, y0 = oy + y * sc, x1 = x0 + dx * sc, y1 = y0 + dy * sc;
            ctx.globalAlpha = na;
            ctx.strokeStyle = "rgba(200,215,235,0.45)"; ctx.lineWidth = 1;
            if (dx || Math.abs(dy) > 24) { ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1 - Math.sign(dy) * fs * 0.2); ctx.stroke(); }
            ctx.fillStyle = "rgba(225,234,245,0.88)";
            ctx.textAlign = dx > 20 ? "left" : dx < -20 ? "right" : "center";
            ctx.textBaseline = dy < 0 ? "bottom" : "top";
            ctx.fillText(text.toUpperCase(), x1 + (dx > 20 ? 6 : dx < -20 ? -6 : 0), y1 + (dy < 0 ? -4 : 4));
          }
          if ("letterSpacing" in ctx) ctx.letterSpacing = "0px";
        }
        ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.globalCompositeOperation = "source-over";
      };

      let tiltX = 0, tiltY = 0;
      const frame = (now) => {
        raf = 0;
        const dt = Math.min(0.05, (now - (last || now)) / 1000); last = now;
        const still = isStill();
        if (!still) {
          time += dt;
          // the pointer tilts the scene; at rest it sways slowly, like the rings on the landing page
          const tx = ptr ? (ptr[0] / W - 0.5) * 2 : Math.sin(time * 0.23) * 0.4, ty = ptr ? (ptr[1] / H - 0.5) * 2 : Math.cos(time * 0.19) * 0.3;
          const f = Math.min(1, dt * 3);
          px += (tx - px) * f; py += (ty - py) * f; lift += ((hover ? 1 : 0) - lift) * Math.min(1, dt * 4);
          if (Math.abs(tiltX - px) > 0.002 || Math.abs(tiltY - py) > 0.002) {
            tiltX = px; tiltY = py;
            stageEl.style.transform = `perspective(1100px) rotateX(${(-py * 6).toFixed(2)}deg) rotateY(${(px * 10).toFixed(2)}deg)`;
          }
          if (tMove < MOVE) tMove = Math.min(MOVE, tMove + dt);
          else if (!hover) {
            tHold += dt;
            if (tHold > 0.5 && !cache[(cur + 1) % stages.length]) layers((cur + 1) % stages.length);
            const bar = bars[cur]; if (bar) bar.style.transform = `scaleX(${Math.min(1, tHold / HOLD)})`;
            if (tHold >= HOLD) { from = cur; cur = (cur + 1) % stages.length; tMove = 0; tHold = 0; mark(cur); }
          } else tHold = Math.max(tHold, 0.5);
        } else {
          tMove = MOVE; from = cur; px = py = lift = 0; stageEl.style.transform = "";
          bars.forEach((b, k) => { if (b) b.style.transform = `scaleX(${k <= cur ? 1 : 0})`; });
        }
        draw();
        if (visible && !still && !document.hidden) raf = requestAnimationFrame(frame);
      };
      const wake = () => { if (!raf && W) { last = 0; raf = requestAnimationFrame(frame); } };

      stageEl.addEventListener("pointermove", (e) => { const r = canvas.getBoundingClientRect(); ptr = [e.clientX - r.left, e.clientY - r.top]; hover = e.pointerType === "mouse"; });
      stageEl.addEventListener("pointerleave", () => { ptr = null; hover = false; });
      new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) wake(); }, { rootMargin: "100px" }).observe(root);
      document.addEventListener("visibilitychange", wake);
      new MutationObserver(wake).observe(doc, { attributes: true, attributeFilter: ["class"] });
      const onResize = () => { resize(); draw(); };
      if ("ResizeObserver" in window) new ResizeObserver(onResize).observe(stageEl);
      else window.addEventListener("resize", onResize);

      const start = () => { resize(); mark(0); if (isStill()) { tMove = MOVE; from = 0; } root.classList.add("is-ready"); wake(); draw(); };
      // the drawings and labels use the site's fonts, so wait for them before the first frame
      (document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve()).then(() => requestAnimationFrame(start));
    });
  }

  /* ---------------------------------------------------------------------- */
  /* Silent video loops: <div class="vloop" data-loop="x.mp4"><img></div>   */
  /* The page holds a still image. The video is fetched and played only     */
  /* while it can be seen, one at a time on small screens, and never when   */
  /* motion is switched off (system setting or "Stop animations").          */
  /* ---------------------------------------------------------------------- */
  const loops = $$(".vloop[data-loop]");
  if (loops.length) {
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)");
    const small = window.matchMedia("(max-width: 900px)");
    const videoOf = (host) => {
      let v = $("video", host);
      if (v) return v;
      v = document.createElement("video");
      v.muted = v.defaultMuted = v.loop = v.playsInline = true;
      v.disablePictureInPicture = v.disableRemotePlayback = true;
      v.setAttribute("aria-hidden", "true"); // the still image carries the description
      v.tabIndex = -1;
      v.addEventListener("playing", () => host.classList.add("is-playing"));
      v.src = host.dataset.loop;
      host.append(v);
      return v;
    };
    // How much of a loop can be seen: the next section slides over the pinned one
    const seen = (host) => {
      const r = host.getBoundingClientRect(), next = host.closest("main > *").nextElementSibling;
      const floor = Math.min(window.innerHeight, next ? next.getBoundingClientRect().top : Infinity);
      return { host, part: (Math.min(r.bottom, floor) - Math.max(r.top, 0)) / (r.height || 1), off: Math.abs(r.top + r.bottom - window.innerHeight) };
    };
    let queued = false;
    const update = () => {
      queued = false;
      const still = calm.matches || doc.classList.contains("a11y-still");
      let play = still || document.hidden ? [] : loops.map(seen).filter((l) => l.part > 0.35);
      if (small.matches) play = play.sort((a, b) => a.off - b.off).slice(0, 1);
      loops.forEach((host) => {
        if (play.some((l) => l.host === host)) {
          const v = videoOf(host);
          if (v.paused) v.play().catch(() => {}); // refused, e.g. in low power mode: the still image stays
        } else {
          const v = $("video", host);
          if (v && !v.paused) v.pause();
          if (still) host.classList.remove("is-playing");
        }
      });
    };
    const queue = () => { if (!queued) { queued = true; requestAnimationFrame(update); } };
    window.addEventListener("scroll", queue, { passive: true });
    window.addEventListener("resize", queue);
    window.addEventListener("load", queue);
    document.addEventListener("visibilitychange", update);
    calm.addEventListener("change", queue);
    small.addEventListener("change", queue);
    new MutationObserver(queue).observe(doc, { attributes: true, attributeFilter: ["class"] });
    queue();
  }

})();
