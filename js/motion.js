// MyCertif — mouvement « fluide » façon Apple (aperçu du design Apple).
// - Ressorts définis comme chez Apple par un amortissement (1 = sans rebond) et une « réponse » en secondes.
// - Courbes CSS linear() calculées à partir de ces ressorts (variables --spring / --spring-bouncy).
// - Entrée des pages, des fenêtres et des feuilles avec un ressort ; sortie par le même chemin.
// - Feuille du bas (affichage du lecteur) : se tire au doigt 1:1, résistance élastique vers le haut,
//   projection de l'élan au relâchement, vitesse transmise au ressort, interruptible à tout instant.
// - Mouvement réduit : simples fondus. Aucun effet ne bloque la saisie.
(function () {
  "use strict";
  const mqReduce = matchMedia("(prefers-reduced-motion: reduce)");
  const reduced = () => mqReduce.matches;
  const root = document.documentElement;

  /* ---------- ressort amorti (Apple : dampingRatio + response) ---------- */
  // x(t) pour un ressort de masse 1 lâché de 0 vers 1, vitesse initiale v0 (en unités de distance / s).
  function springSolver(damping, response, v0 = 0) {
    const w0 = 2 * Math.PI / response, z = damping;
    if (z < 1) {
      const wd = w0 * Math.sqrt(1 - z * z);
      const A = 1, B = (z * w0 * A - v0) / wd;   // écart initial 1 (de 0 à la cible 1)
      return t => 1 - Math.exp(-z * w0 * t) * (A * Math.cos(wd * t) + B * Math.sin(wd * t));
    }
    const B = w0 - v0;   // amortissement critique
    return t => 1 - Math.exp(-w0 * t) * (1 + B * t);
  }
  /** Courbe CSS linear() + durée de stabilisation pour un ressort. */
  function springCSS(damping, response) {
    const f = springSolver(damping, response);
    let settle = response * 3;
    for (let t = response * 0.5; t < 4; t += 0.01) {   // fin quand le mouvement reste sous 0,1 %
      let ok = true;
      for (let k = t; k < t + 0.25; k += 0.02) if (Math.abs(1 - f(k)) > 0.001) { ok = false; break; }
      if (ok) { settle = t; break; }
    }
    const n = 48, pts = [];
    for (let i = 0; i <= n; i++) pts.push(+f(settle * i / n).toFixed(4));
    pts[n] = 1;
    return { easing: `linear(${pts.join(", ")})`, dur: Math.round(settle * 1000) };
  }
  const SPRING = springCSS(1, 0.38);          // UI par défaut : sans rebond
  const SPRING_BOUNCY = springCSS(0.8, 0.32); // feuilles / élan : léger rebond
  const linearOK = CSS.supports("animation-timing-function", "linear(0, 1)");
  if (linearOK) {
    root.style.setProperty("--spring", SPRING.easing); root.style.setProperty("--spring-dur", SPRING.dur + "ms");
    root.style.setProperty("--spring-bouncy", SPRING_BOUNCY.easing); root.style.setProperty("--spring-bouncy-dur", SPRING_BOUNCY.dur + "ms");
  }
  const ease = s => (linearOK ? s.easing : "cubic-bezier(.2, .8, .2, 1)");

  /** Anime en partant de la valeur affichée (interruptible) : annule l'animation en cours après avoir lu l'état. */
  function animateFromCurrent(el, to, spring, extra = {}) {
    const cs = getComputedStyle(el);
    const from = { transform: cs.transform === "none" ? "none" : cs.transform, opacity: cs.opacity };
    el.getAnimations().forEach(a => a.cancel());
    return el.animate([from, to], { duration: spring.dur, easing: ease(spring), fill: "both", ...extra });
  }

  /* ---------- simulation de ressort image par image (vitesse transmise) ---------- */
  function runSpring({ from, to, velocity = 0, damping = 1, response = 0.35, onUpdate, onDone }) {
    const k = Math.pow(2 * Math.PI / response, 2), c = 4 * Math.PI * damping / response;
    let x = from, v = velocity, last = performance.now(), raf = 0, stopped = false;
    const step = now => {
      if (stopped) return;
      let dt = Math.min((now - last) / 1000, 1 / 30); last = now;
      // sous-pas pour la stabilité
      for (let i = 0; i < 4; i++) { const h = dt / 4, a = -k * (x - to) - c * v; v += a * h; x += v * h; }
      onUpdate(x, v);
      if (Math.abs(x - to) < 0.3 && Math.abs(v) < 5) { onUpdate(to, 0); onDone && onDone(); return; }
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return { stop() { stopped = true; cancelAnimationFrame(raf); }, get value() { return x; }, get velocity() { return v; } };
  }
  // projection de l'élan (code d'exemple « Designing Fluid Interfaces »)
  const project = (v, d = 0.998) => (v / 1000) * d / (1 - d);
  const rubberband = (over, dim, c = 0.55) => (over * dim * c) / (dim + c * Math.abs(over));

  /* ---------- :active sur Android (WebView) : un écouteur tactile suffit ---------- */
  addEventListener("touchstart", () => {}, { passive: true });

  /* ---------- changement de thème en fondu (pas de saut de luminosité) ---------- */
  addEventListener("click", e => {
    if (!e.target.closest || !e.target.closest("#btn-theme")) return;
    root.classList.add("theme-anim");
    clearTimeout(root._thT); root._thT = setTimeout(() => root.classList.remove("theme-anim"), 450);
  }, true);

  /* ---------- entrée des pages (seulement quand on change d'onglet / de route) ---------- */
  let routeChanged = false, lastHash = location.hash;
  addEventListener("hashchange", () => {
    const base = h => h.split("?")[0].split("/").slice(0, 2).join("/");
    if (base(location.hash) !== base(lastHash)) routeChanged = true;
    lastHash = location.hash;
  });
  function enterPage(app) {
    if (reduced()) { app.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 180, easing: "ease-out" }); return; }
    app.getAnimations().forEach(a => a.cancel());
    app.animate([{ opacity: 0, transform: "translateY(12px)" }, { opacity: 1, transform: "none" }],
      { duration: SPRING.dur, easing: ease(SPRING) });
  }

  /* ---------- fenêtres et feuilles : entrée par un chemin, sortie par le même ---------- */
  const OVERLAY = ".bk-modal-ov, .cast-ov";
  function sheetAxis(ov) {
    if (!ov.classList.contains("bk-sheet-ov")) return null;
    const bottom = ov.classList.contains("bk-look-ov") && matchMedia("(max-width: 640px)").matches;
    return bottom ? "y" : "x";
  }
  function surfaceOf(ov) { return ov.querySelector(".bk-sheet, .bk-modal, .cast-modal, .panel") || ov.firstElementChild; }
  function hidden(axis) { return axis === "y" ? "translateY(105%)" : axis === "x" ? "translateX(105%)" : "translateY(8px) scale(.94)"; }

  function enterOverlay(ov) {
    const s = surfaceOf(ov); if (!s) return;
    const axis = sheetAxis(ov);
    ov.animate([{ opacity: 0 }, { opacity: 1 }], { duration: reduced() ? 160 : 220, easing: "ease-out" });
    if (reduced()) return;
    const spring = axis ? SPRING_BOUNCY : SPRING;
    // « matérialiser » : flou + échelle ensemble pour les fenêtres, glissement pour les feuilles
    const fromF = axis ? { transform: hidden(axis) } : { transform: hidden(null), opacity: 0, filter: "blur(8px)" };
    s.animate([fromF, { transform: "none", opacity: 1, filter: "blur(0)" }], { duration: spring.dur, easing: ease(spring) });
    if (axis === "y") attachDrag(ov, s);
  }
  // Le code de l'appli retire la fenêtre d'un coup : on rejoue la sortie avec une copie inerte.
  function exitOverlay(ov) {
    const s = surfaceOf(ov); if (!s || ov.querySelector("video, audio, iframe")) return;   // jamais de copie d'un lecteur
    const axis = sheetAxis(ov);
    const ghost = ov.cloneNode(true);
    ghost.setAttribute("aria-hidden", "true"); ghost.inert = true; ghost.style.pointerEvents = "none";
    ghost.classList.add("mc-ghost");
    document.body.appendChild(ghost);
    const gs = surfaceOf(ghost);
    // la copie repart de la position affichée (ex. feuille déjà tirée vers le bas)
    if (s.style.transform) gs.style.transform = s.style.transform;
    const out = ghost.animate([{ opacity: 1 }, { opacity: 0 }], { duration: reduced() ? 160 : 260, easing: "ease-in", fill: "forwards" });
    if (!reduced() && gs) {
      const spring = SPRING;
      gs.animate([{ transform: gs.style.transform || "none" }, { transform: hidden(axis), opacity: axis ? 1 : 0 }],
        { duration: Math.min(spring.dur, 420), easing: ease(spring), fill: "forwards" });
    }
    out.onfinish = () => ghost.remove();
    setTimeout(() => ghost.remove(), 800);
  }

  /* ---------- feuille du bas : tirer pour fermer ---------- */
  function attachDrag(ov, sheet) {
    let start = 0, startT = 0, y = 0, dragging = false, decided = false, hist = [], anim = null, pid = 0;
    const set = v => { y = v; sheet.style.transform = v ? `translateY(${v}px)` : ""; };
    sheet.addEventListener("pointerdown", e => {
      if (e.button > 0) return;
      // seulement depuis le haut de la feuille, ou quand son contenu est en haut
      const rect = sheet.getBoundingClientRect();
      if (e.clientY - rect.top > 64 && sheet.scrollTop > 0) return;
      if (e.target.closest("input, select, textarea, button[role=slider], input[type=range]")) return;
      if (anim) { anim.stop(); anim = null; }            // on rattrape la feuille en plein vol
      sheet.getAnimations().forEach(a => { a.commitStyles && a.commitStyles(); a.cancel(); });
      const m = /translateY\(([-\d.]+)px\)/.exec(sheet.style.transform || ""); y = m ? +m[1] : 0;
      start = e.clientY - y; startT = e.clientY; dragging = true; decided = false; pid = e.pointerId;
      hist = [{ y, t: performance.now() }];
    });
    sheet.addEventListener("pointermove", e => {
      if (!dragging || e.pointerId !== pid) return;
      if (!decided) {
        if (Math.abs(e.clientY - startT) < 10) return;     // hystérésis avant de choisir le geste
        if (e.clientY < startT && y <= 0) { dragging = false; return; }   // vers le haut : on laisse défiler
        decided = true; sheet.setPointerCapture(pid);
      }
      let v = e.clientY - start;
      if (v < 0) v = -rubberband(-v, sheet.offsetHeight);   // au-delà du haut : résistance élastique
      set(v);
      const now = performance.now(); hist.push({ y: v, t: now }); while (hist.length > 1 && now - hist[0].t > 100) hist.shift();
      e.preventDefault();
    });
    const end = e => {
      if (!dragging || e.pointerId !== pid) return;
      dragging = false; if (!decided) return;
      // le relâchement d'un glissé ne doit pas compter comme un clic sur le voile
      const eat = ev => { if (!ev.isTrusted) return; ev.stopImmediatePropagation(); ev.preventDefault(); };
      ov.addEventListener("click", eat, true); setTimeout(() => ov.removeEventListener("click", eat, true), 60);
      const a = hist[0], b = hist[hist.length - 1];
      const vel = b.t > a.t ? (b.y - a.y) / ((b.t - a.t) / 1000) : 0;   // px/s
      const h = sheet.offsetHeight, projected = y + project(vel);
      const dismiss = projected > h * 0.4;
      if (dismiss) {
        if (reduced()) { set(0); ov.click(); return; }
        anim = runSpring({ from: y, to: h + 20, velocity: vel, damping: 1, response: 0.3, onUpdate: set,
          onDone: () => { ov.__noGhost = true; sheet.style.transform = `translateY(${h + 20}px)`; ov.dispatchEvent(new MouseEvent("click", { bubbles: true })); } });
      } else {
        anim = runSpring({ from: y, to: 0, velocity: vel, damping: 0.8, response: 0.3, onUpdate: set, onDone: () => (anim = null) });
      }
    };
    sheet.addEventListener("pointerup", end); sheet.addEventListener("pointercancel", end);
  }

  /* ---------- observation du DOM ---------- */
  function start() {
    const app = document.getElementById("app");
    if (app) new MutationObserver(() => { if (routeChanged) { routeChanged = false; enterPage(app); } })
      .observe(app, { childList: true });
    new MutationObserver(muts => {
      for (const m of muts) {
        m.addedNodes.forEach(n => { if (n.nodeType === 1 && n.matches(OVERLAY) && !n.classList.contains("mc-ghost")) enterOverlay(n); });
        m.removedNodes.forEach(n => { if (n.nodeType === 1 && n.matches(OVERLAY) && !n.classList.contains("mc-ghost") && !n.__noGhost) exitOverlay(n); });
      }
    }).observe(document.body, { childList: true, subtree: true });
  }
  if (document.readyState === "loading") addEventListener("DOMContentLoaded", start); else start();

  window.MCMotion = { springSolver, springCSS, runSpring, project, rubberband };
})();
