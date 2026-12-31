/* ============================================================================
   DESIGN.MD — «Светлое жидкое стекло»
   app.js · демо: тема, плотность, тост, кольцо, свотчи токенов
   ========================================================================== */

(function () {
  "use strict";

  var root = document.documentElement;
  var STORAGE_THEME = "glass-theme";
  var STORAGE_DENSITY = "glass-density";
  var systemDark = window.matchMedia("(prefers-color-scheme: dark)");

  /* ---------- Тема ---------- */

  function resolveTheme(mode) {
    return mode === "system" ? (systemDark.matches ? "dark" : "light") : mode;
  }

  function applyTheme(mode, persist) {
    var resolved = resolveTheme(mode);
    root.dataset.theme = resolved;
    root.dataset.themeMode = mode;
    root.style.colorScheme = resolved;
    if (persist !== false) localStorage.setItem(STORAGE_THEME, mode);

    document.querySelectorAll("[data-theme-set]").forEach(function (btn) {
      btn.setAttribute("aria-pressed", String(btn.dataset.themeSet === mode));
    });

    var meta = document.querySelector('meta[name="color-scheme"]');
    if (meta) meta.setAttribute("content", resolved === "dark" ? "dark light" : "light dark");

    renderSwatches();
  }

  document.querySelectorAll("[data-theme-set]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      applyTheme(btn.dataset.themeSet, true);
    });
  });

  systemDark.addEventListener("change", function () {
    if (root.dataset.themeMode === "system") applyTheme("system", false);
  });

  /* ---------- Плотность ---------- */

  function applyDensity(mode, persist) {
    root.dataset.density = mode;
    if (persist !== false) localStorage.setItem(STORAGE_DENSITY, mode);
    document.querySelectorAll("[data-density-set]").forEach(function (btn) {
      btn.setAttribute("aria-pressed", String(btn.dataset.densitySet === mode));
    });
  }

  document.querySelectorAll("[data-density-set]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      applyDensity(btn.dataset.densitySet, true);
    });
  });

  /* ---------- Свотчи токенов ---------- */

  var TOKENS = [
    { token: "--bg", label: "Фон", always: true },
    { token: "--bg-top", label: "Фон, верх" },
    { token: "--bg-bottom", label: "Фон, низ" },
    { token: "--glass", label: "Стекло" },
    { token: "--glass-strong", label: "Стекло плотное" },
    { token: "--text", label: "Текст" },
    { token: "--muted", label: "Вторичный текст" },
    { token: "--line", label: "Линии" },
    { token: "--accent", label: "Акцент" },
    { token: "--danger", label: "Ошибки" }
  ];

  function renderSwatches() {
    var host = document.getElementById("swatches");
    if (!host) return;

    var styles = getComputedStyle(root);
    host.innerHTML = "";

    TOKENS.forEach(function (item) {
      var raw = styles.getPropertyValue(item.token).trim();
      var chip = document.createElement("div");
      chip.className = "swatch";

      var color = document.createElement("div");
      color.className = "swatch__chip";
      color.style.background = "var(" + item.token + ")";
      color.style.borderBottom = "1px solid var(--line)";

      var meta = document.createElement("div");
      meta.className = "swatch__meta";

      var name = document.createElement("span");
      name.className = "swatch__name";
      name.textContent = item.label;

      var value = document.createElement("span");
      value.className = "swatch__value";
      value.textContent = raw || item.token;

      meta.append(name, value);
      chip.append(color, meta);
      host.append(chip);
    });
  }

  /* ---------- Тост ---------- */

  var toast = document.getElementById("toast");
  var toastText = document.getElementById("toastText");
  var toastTimer = null;

  function showToast(message) {
    if (!toast) return;
    toastText.textContent = message || "Изменения сохранены";
    toast.classList.add("is-open");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(hideToast, 4000);
  }

  function hideToast() {
    if (!toast) return;
    toast.classList.remove("is-open");
    clearTimeout(toastTimer);
  }

  document.querySelectorAll("[data-toast]").forEach(function (el) {
    el.addEventListener("click", function () {
      showToast(el.textContent.trim() || "Готово");
    });
  });

  var closeBtn = document.getElementById("toastClose");
  if (closeBtn) closeBtn.addEventListener("click", hideToast);

  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape") hideToast();
  });

  /* ---------- Кольцо таймера ---------- */

  var arc = document.querySelector(".ring__arc");
  var ringBtn = document.getElementById("ringStep");
  var CIRCUMFERENCE = 2 * Math.PI * 60;
  var percent = 73;

  function setRing(value) {
    percent = Math.min(100, Math.max(0, value));
    if (arc) {
      arc.style.strokeDashoffset = String(CIRCUMFERENCE * (1 - percent / 100));
      var svg = arc.closest("svg");
      if (svg) svg.setAttribute("aria-label", "Осталось " + Math.round(percent) + " процентов сессии");
    }
  }

  if (ringBtn) {
    ringBtn.addEventListener("click", function () {
      setRing(percent - 15 < 10 ? 90 : percent - 15);
    });
  }

  /* ---------- Демо-вкладки ---------- */

  document.querySelectorAll('[role="tablist"]').forEach(function (list) {
    list.addEventListener("click", function (e) {
      var tab = e.target.closest('[role="tab"]');
      if (!tab) return;
      list.querySelectorAll('[role="tab"]').forEach(function (t) {
        t.setAttribute("aria-selected", String(t === tab));
      });
    });
  });

  /* ---------- Старт ---------- */

  applyTheme(root.dataset.themeMode || "system", false);
  applyDensity(root.dataset.density || "comfy", false);
  setRing(73);
})();
