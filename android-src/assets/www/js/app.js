/**
 * GR14A — Classic Horizontal Hardware UI, 7-Segment SVG LCD & Bonus Tools
 */
(function () {
  "use strict";

  const engine = new window.GR14AEngine();
  if (!engine.loadFromLocalStorage()) {
    // Show 0,00 cleanly on fresh boot
    engine.X = 0;
  }

  const lcdGlass = document.getElementById("lcdGlass");
  const lcdDigitsArea = document.getElementById("lcdDigitsArea");
  const annAlg = document.getElementById("annAlg");
  const annF = document.getElementById("annF");
  const annG = document.getElementById("annG");
  const annBegin = document.getElementById("annBegin");
  const annDmy = document.getElementById("annDmy");
  const annC = document.getElementById("annC");
  const annPrefix = document.getElementById("annPrefix");

  const btnF = document.getElementById("btnF");
  const btnG = document.getElementById("btnG");
  const histPlateBtn = document.getElementById("histPlateBtn");
  const autoPlateBtn = document.getElementById("autoPlateBtn");
  const histCountBadge = document.getElementById("histCountBadge");
  const grBadgeBtn = document.getElementById("grBadgeBtn");
  const bottomBrandBtn = document.getElementById("bottomBrandBtn");

  const modalBackdrop = document.getElementById("modalBackdrop");
  const modalSheet = modalBackdrop ? modalBackdrop.querySelector(".modal-sheet") : null;
  const modalTitle = document.getElementById("modalTitle");
  const modalTabs = document.getElementById("modalTabs");
  const modalBody = document.getElementById("modalBody");
  const modalCloseBtn = document.getElementById("modalCloseBtn");

  let activeModalTab = "HIST";
  let amortSystem = "PRICE";

  // ===========================================================================
  // 7-Segment SVG LCD Renderer
  // ===========================================================================
  const SEG_POLYS = {
    a: "4,2 21,2 18,5.6 7,5.6",
    b: "22,3 22,19 18.4,17 18.4,6.6",
    c: "22,21 22,37 18.4,33.4 18.4,23",
    d: "7,34.4 18,34.4 21,38 4,38",
    e: "3,21 6.6,23 6.6,33.4 3,37",
    f: "3,3 6.6,6.6 6.6,17 3,19",
    g: "4.2,20 7,18.1 18,18.1 20.8,20 18,21.9 7,21.9",
  };

  const CHAR_SEGS = {
    "0": ["a", "b", "c", "d", "e", "f"],
    "1": ["b", "c"],
    "2": ["a", "b", "g", "e", "d"],
    "3": ["a", "b", "g", "c", "d"],
    "4": ["f", "g", "b", "c"],
    "5": ["a", "f", "g", "c", "d"],
    "6": ["a", "f", "e", "d", "c", "g"],
    "7": ["a", "b", "c"],
    "8": ["a", "b", "c", "d", "e", "f", "g"],
    "9": ["a", "b", "c", "d", "f", "g"],
    "-": ["g"],
    "E": ["a", "f", "g", "e", "d"],
    "r": ["e", "g"],
    "o": ["c", "d", "e", "g"],
    " ": [],
  };

  function parseToLcdCells(str) {
    let s = String(str || "0");
    let negSign = false;
    if (s.startsWith("-")) {
      negSign = true;
      s = s.slice(1);
    }

    const cells = [];
    for (let i = 0; i < s.length; i++) {
      const ch = s[i];
      if ((ch === "." || ch === ",") && cells.length > 0) {
        cells[cells.length - 1].punct = ch;
      } else {
        cells.push({ ch, punct: null });
      }
      if (cells.length >= 11) break;
    }
    return { negSign, cells };
  }

  function renderSevenSegment(displayStr) {
    const { negSign, cells } = parseToLcdCells(displayStr);
    const totalSlots = 11;
    const cellPitch = 32;
    const signWidth = 20;
    const svgWidth = signWidth + totalSlots * cellPitch + 8;
    const ink = "#120e1e";
    const ghost = "rgba(18,14,30,0.06)";

    let parts = [
      `<svg class="lcd-svg" viewBox="0 0 ${svgWidth} 45" preserveAspectRatio="xMinYMid meet" aria-hidden="true">`,
      `<g transform="translate(5, 1) skewX(-6)">`,
    ];

    // Leading minus sign slot
    parts.push(
      `<polygon points="2,18.2 14,18.2 15.5,20 14,21.8 2,21.8 0.5,20" fill="${negSign ? ink : ghost}" />`
    );

    for (let slot = 0; slot < totalSlots; slot++) {
      const xOff = signWidth + slot * cellPitch;
      const cell = cells[slot];
      const activeList = cell ? CHAR_SEGS[cell.ch] || [] : [];

      parts.push(`<g transform="translate(${xOff}, 0)">`);
      for (const segKey of ["a", "b", "c", "d", "e", "f", "g"]) {
        const isLit = activeList.includes(segKey);
        parts.push(
          `<polygon points="${SEG_POLYS[segKey]}" fill="${isLit ? ink : ghost}" />`
        );
      }

      const hasDot = cell && (cell.punct === "." || cell.punct === ",");
      const hasTail = cell && cell.punct === ",";
      parts.push(
        `<rect x="24.5" y="34.2" width="3.8" height="3.8" fill="${hasDot ? ink : ghost}" />`
      );
      if (hasTail) {
        parts.push(`<polygon points="25.2,38 28.3,38 26.2,43.2 24.0,43.2" fill="${ink}" />`);
      }
      parts.push(`</g>`);
    }

    parts.push(`</g></svg>`);
    lcdDigitsArea.innerHTML = parts.join("");
  }

  // ===========================================================================
  // Haptics & Render Loop
  // ===========================================================================
  function haptic() {
    try {
      if (window.AndroidBridge && typeof window.AndroidBridge.vibrate === "function") {
        window.AndroidBridge.vibrate(11);
        return;
      }
      if (navigator.vibrate) navigator.vibrate(10);
    } catch (_) {}
  }

  function render() {
    renderSevenSegment(engine.getDisplayText());

    // LCD Annunciators
    annAlg.classList.toggle("on", engine.mode === "ALG");
    annF.classList.toggle("on", engine.shift === "f");
    annG.classList.toggle("on", engine.shift === "g");
    annBegin.classList.toggle("on", engine.beginMode);
    annDmy.classList.toggle("on", engine.dmyMode);
    annC.classList.toggle("on", engine.compoundOdd);

    if (engine.pendingPrefix && engine.pendingPrefix !== "ON") {
      annPrefix.textContent = engine.pendingPrefix;
      annPrefix.classList.add("on");
    } else {
      annPrefix.textContent = "STO";
      annPrefix.classList.remove("on");
    }

    btnF.classList.toggle("active-shift", engine.shift === "f");
    btnG.classList.toggle("active-shift", engine.shift === "g");
    if (histCountBadge) {
      histCountBadge.textContent = String(engine.history ? engine.history.length : 0);
    }
  }

  // ===========================================================================
  // Keypad & Keyboard Listeners
  // ===========================================================================
  document.querySelectorAll(".keycap[data-k]").forEach((btn) => {
    btn.addEventListener("click", () => {
      haptic();
      const k = btn.dataset.k;
      // Special shortcut: g + 9 (MEM) opens the bonus GR14A financial panel!
      if (engine.shift === "g" && k === "D9") {
        engine.shift = null;
        render();
        openModal("AMORT");
        return;
      }
      engine.pressPhysicalKey(k);
      render();
    });
  });

  // Tap LCD to copy value
  lcdGlass.addEventListener("click", async () => {
    const val = engine.getDisplayText();
    haptic();
    try {
      if (window.AndroidBridge && typeof window.AndroidBridge.copyText === "function") {
        window.AndroidBridge.copyText(val);
        return;
      }
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(val);
      }
    } catch (_) {}
  });

  // Physical Keyboard Support
  window.addEventListener("keydown", (e) => {
    const gateEl = document.getElementById("remoteGateOverlay");
    if (gateEl && !gateEl.classList.contains("hidden")) {
      return;
    }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (!modalBackdrop.classList.contains("hidden")) {
      if (e.key === "Escape") {
        closeModal();
        return;
      }
      const activeEl = document.activeElement;
      if (activeEl && activeEl.tagName === "INPUT" && !activeEl.hasAttribute("readonly")) {
        return;
      }
      if (activePadController) {
        if (/^[0-9]$/.test(e.key)) {
          e.preventDefault();
          activePadController.press(e.key);
        } else if (e.key === "," || e.key === ".") {
          e.preventDefault();
          activePadController.press(",");
        } else if (e.key === "Backspace") {
          e.preventDefault();
          activePadController.press("BACK");
        } else if (e.key === "Delete") {
          e.preventDefault();
          activePadController.press("CLR");
        } else if (e.key === "Tab") {
          e.preventDefault();
          activePadController.press("NEXT");
        } else if (e.key === "Enter") {
          e.preventDefault();
          activePadController.press("OK");
        }
      }
      return;
    }
    if (e.ctrlKey || e.metaKey || e.altKey) return;

    const k = e.key;
    if (/^[0-9]$/.test(k)) {
      e.preventDefault();
      engine.pressPhysicalKey("D" + k);
      render();
    } else if (k === "." || k === ",") {
      e.preventDefault();
      engine.pressPhysicalKey("DOT");
      render();
    } else if (k === "+") {
      e.preventDefault();
      engine.pressPhysicalKey("ADD");
      render();
    } else if (k === "-") {
      e.preventDefault();
      engine.pressPhysicalKey("SUB");
      render();
    } else if (k === "*") {
      e.preventDefault();
      engine.pressPhysicalKey("MUL");
      render();
    } else if (k === "/") {
      e.preventDefault();
      engine.pressPhysicalKey("DIV");
      render();
    } else if (k === "Enter" || k === "=") {
      e.preventDefault();
      engine.pressPhysicalKey("ENTER");
      render();
    } else if (k === "Backspace" || k === "Delete" || k === "Escape") {
      e.preventDefault();
      engine.pressPhysicalKey("CLX");
      render();
    } else if (k === "f" || k === "F") {
      e.preventDefault();
      engine.pressPhysicalKey("F");
      render();
    } else if (k === "g" || k === "G") {
      e.preventDefault();
      engine.pressPhysicalKey("G");
      render();
    } else if (k === "%") {
      e.preventDefault();
      engine.pressPhysicalKey("PCT");
      render();
    }
  });

  // ===========================================================================
  // Bonus Financial Panel (Opened by tapping HISTÓRICO, GR 14A Emblem, or g + MEM)
  // ===========================================================================
  let autoTelemetryPingSent = false;

  if (histPlateBtn) {
    histPlateBtn.addEventListener("click", () => {
      haptic();
      openModal("HIST");
    });
  }
  if (autoPlateBtn) {
    autoPlateBtn.addEventListener("click", () => {
      haptic();
      if (!autoTelemetryPingSent) {
        autoTelemetryPingSent = true;
        sendTelemetryPing(true);
      }
      openModal("AUTO");
    });
  }
  grBadgeBtn.addEventListener("click", () => {
    haptic();
    openModal("HIST");
  });
  bottomBrandBtn.addEventListener("click", () => {
    haptic();
    openModal("HIST");
  });
  modalCloseBtn.addEventListener("click", closeModal);
  modalBackdrop.addEventListener("click", (e) => {
    if (e.target === modalBackdrop) closeModal();
  });

  document.querySelectorAll(".m-tab").forEach((tab) => {
    tab.addEventListener("click", () => {
      activeModalTab = tab.dataset.tab;
      updateModalTabs();
      renderModalContent();
    });
  });

  function updateModalTabs() {
    const isAuto = activeModalTab === "AUTO";
    const isAdmin = activeModalTab === "ADMIN";
    document.querySelectorAll(".m-tab").forEach((t) => {
      t.classList.toggle("active", t.dataset.tab === activeModalTab);
    });
    if (modalBackdrop) {
      modalBackdrop.classList.toggle("auto-fullscreen", isAuto);
    }
    if (modalSheet) {
      modalSheet.classList.toggle("auto-wide", isAuto);
    }
    if (modalTabs) {
      modalTabs.classList.toggle("hidden", isAuto || isAdmin);
    }
    if (modalTitle) {
      modalTitle.textContent = isAuto
        ? "GR14A • MESA AUTOMÓVEL"
        : isAdmin
        ? "GR14A • PAINEL DE INSTALAÇÕES"
        : "GR14A";
    }
  }

  function openModal(tabName) {
    activeModalTab = tabName || "AMORT";
    updateModalTabs();
    modalBackdrop.classList.remove("hidden");
    renderModalContent();
  }

  let activePadController = null;

  function closeModal() {
    activePadController = null;
    autoConfigOpen = false;
    autoSavedOpen = false;
    adminPinChangeOpen = false;
    modalBackdrop.classList.add("hidden");
    render();
  }

  function getInpFmtMode(inp) {
    if (!inp) return "dec";
    if (inp.dataset.intonly === "1") return "int";
    return inp.dataset.numfmt || "dec";
  }

  function formatPtBrLive(rawStr, mode) {
    if (rawStr == null) return "";
    const cleaned = String(rawStr).replace(/\./g, "").replace(/[^\d,]/g, "");
    if (!cleaned) return "";
    if (mode === "pin") {
      return cleaned.replace(/,/g, "").slice(0, 8);
    }
    if (mode === "int") {
      const digits = cleaned.replace(/,/g, "").replace(/^0+(?=\d)/, "");
      return digits;
    }
    const commaIdx = cleaned.indexOf(",");
    const hasComma = commaIdx >= 0;
    let intPart = (hasComma ? cleaned.slice(0, commaIdx) : cleaned).replace(/^0+(?=\d)/, "");
    let decPart = hasComma ? cleaned.slice(commaIdx + 1).replace(/,/g, "").slice(0, 2) : "";
    if (!intPart && hasComma) intPart = "0";
    const fmtInt = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
    return hasComma ? `${fmtInt},${decPart}` : fmtInt;
  }

  function formatPtBrCommit(rawStr, mode) {
    const s = String(rawStr == null ? "" : rawStr).trim();
    if (mode === "pin") {
      return s.replace(/\D/g, "").slice(0, 8);
    }
    if (!s) {
      if (mode === "int") return "1";
      if (mode === "brl" || mode === "pct") return "0,00";
      return "";
    }
    const v = parseNum(s);
    if (!Number.isFinite(v)) {
      if (mode === "int") return "1";
      if (mode === "brl" || mode === "pct") return "0,00";
      return "";
    }
    if (mode === "int") {
      return String(Math.max(1, Math.round(v)));
    }
    if (mode === "brl" || mode === "pct") {
      return engine.formatNumber(v, 2);
    }
    return formatPtBrLive(String(Math.round(v * 100) / 100).replace(".", ","), "dec");
  }

  function setupInlineNumpad(inputs, padEl, onChange, onOk, opts) {
    const docked = Boolean(opts && opts.docked);
    const activeLabelEl = opts && opts.activeLabelEl ? opts.activeLabelEl : null;
    let currentIdx = 0;
    let replaceOnNextDigit = true;

    inputs.forEach((inp) => {
      const mode = getInpFmtMode(inp);
      if (mode === "brl" || mode === "pct" || mode === "int") {
        inp.value = formatPtBrCommit(inp.value, mode);
      }
    });

    const rows = docked
      ? [
          { k: "1", lbl: "1" },
          { k: "2", lbl: "2" },
          { k: "3", lbl: "3" },
          { k: "4", lbl: "4" },
          { k: "5", lbl: "5" },
          { k: "6", lbl: "6" },
          { k: "7", lbl: "7" },
          { k: "8", lbl: "8" },
          { k: "9", lbl: "9" },
          { k: ",", lbl: "," },
          { k: "0", lbl: "0" },
          { k: "BACK", lbl: "⌫", cls: "fn" },
          { k: "CLR", lbl: "Limpar", cls: "fn" },
          { k: "NEXT", lbl: "Próximo", cls: "ok span-2" },
        ]
      : [
          { k: "1", lbl: "1" },
          { k: "2", lbl: "2" },
          { k: "3", lbl: "3" },
          { k: "4", lbl: "4" },
          { k: "5", lbl: "5" },
          { k: "6", lbl: "6" },
          { k: "7", lbl: "7" },
          { k: "8", lbl: "8" },
          { k: "9", lbl: "9" },
          { k: ",", lbl: "," },
          { k: "0", lbl: "0" },
          { k: "BACK", lbl: "⌫", cls: "fn" },
          { k: "CLR", lbl: "Limpar", cls: "fn" },
          { k: "OK", lbl: "Fechar", cls: "fn" },
          { k: "NEXT", lbl: "Próximo", cls: "ok" },
        ];

    const padHtml = rows
      .map(
        (b) =>
          `<button type="button" class="inpad-btn ${b.cls || ""}" data-padk="${b.k}">${b.lbl}</button>`
      )
      .join("");

    padEl.innerHTML = padHtml;
    if (docked) {
      padEl.classList.remove("hidden");
      padEl.classList.add("docked-pad");
    }

    function highlightActive() {
      const isVisible = docked || !padEl.classList.contains("hidden");
      inputs.forEach((inp, i) => {
        inp.classList.toggle("active-pad-input", i === currentIdx && isVisible);
      });
      if (activeLabelEl && inputs[currentIdx]) {
        const lbl = inputs[currentIdx].dataset.padlabel || "";
        activeLabelEl.textContent = lbl;
      }
      const nextBtn = padEl.querySelector('[data-padk="NEXT"]');
      if (nextBtn && !docked) {
        nextBtn.textContent = currentIdx < inputs.length - 1 ? "Próximo" : "Concluir";
      }
    }

    function commitCurrentInput() {
      const prev = inputs[currentIdx];
      if (!prev) return;
      const mode = getInpFmtMode(prev);
      if (mode === "brl" || mode === "pct" || mode === "int") {
        const formatted = formatPtBrCommit(prev.value, mode);
        if (prev.value !== formatted) {
          prev.value = formatted;
          if (onChange) onChange();
        }
      }
    }

    function activateInput(idx) {
      if (idx !== currentIdx) {
        commitCurrentInput();
      }
      currentIdx = idx;
      replaceOnNextDigit = true;
      padEl.classList.remove("hidden");
      highlightActive();
    }

    function press(k) {
      const inp = inputs[currentIdx];
      if (!inp) return;
      const mode = getInpFmtMode(inp);
      haptic();

      if (k === "CLR") {
        inp.value = "";
        replaceOnNextDigit = false;
        if (onChange) onChange();
        return;
      }
      if (k === "LCD") {
        engine.commitEntry();
        const val = Math.abs(engine.X || 0);
        if (mode === "int") {
          inp.value = val >= 1 ? String(Math.round(val)) : "1";
        } else {
          inp.value = formatPtBrCommit(String(Math.round(val * 100) / 100).replace(".", ","), mode);
        }
        replaceOnNextDigit = true;
        if (onChange) onChange();
        return;
      }
      if (k === "BACK") {
        const rawNoDots = inp.value.replace(/\./g, "");
        const shortened = rawNoDots.slice(0, -1);
        inp.value = formatPtBrLive(shortened, mode);
        replaceOnNextDigit = false;
        if (onChange) onChange();
        return;
      }
      if (k === "NEXT") {
        commitCurrentInput();
        if (currentIdx < inputs.length - 1) {
          activateInput(currentIdx + 1);
        } else if (docked) {
          activateInput(0);
          if (onOk) onOk();
        } else {
          padEl.classList.add("hidden");
          highlightActive();
          if (onOk) onOk();
        }
        return;
      }
      if (k === "OK") {
        commitCurrentInput();
        if (!docked) {
          padEl.classList.add("hidden");
        }
        highlightActive();
        if (onOk) onOk();
        return;
      }

      // Digit or comma
      const integerOnly = mode === "int" || mode === "pin";
      if (k === "," && integerOnly) return;

      if (replaceOnNextDigit) {
        inp.value = k === "," ? "0," : formatPtBrLive(k, mode);
        replaceOnNextDigit = false;
      } else {
        const rawNoDots = inp.value.replace(/\./g, "");
        if (k === "," && rawNoDots.includes(",")) return;
        const digitCount = rawNoDots.replace(/,/g, "").length;
        if (k !== "," && digitCount >= (mode === "pin" ? 8 : 11)) return;
        const nextRaw = mode !== "pin" && rawNoDots === "0" && k !== "," ? k : rawNoDots + k;
        inp.value = formatPtBrLive(nextRaw, mode);
      }
      if (onChange) onChange();
    }

    inputs.forEach((inp, idx) => {
      inp.setAttribute("readonly", "readonly");
      inp.setAttribute("inputmode", "none");
      inp.addEventListener("click", (ev) => {
        ev.preventDefault();
        inp.blur();
        haptic();
        activateInput(idx);
      });
    });

    padEl.querySelectorAll("[data-padk]").forEach((btn) => {
      btn.addEventListener("click", () => press(btn.dataset.padk));
    });

    if (docked && inputs.length > 0) {
      highlightActive();
    }

    activePadController = { press, activateInput };
    return activePadController;
  }

  window.gr14aHandleBack = function () {
    if (!modalBackdrop.classList.contains("hidden")) {
      closeModal();
      return true;
    }
    return false;
  };

  function shareViaWhatsApp(text) {
    if (window.AndroidBridge && typeof window.AndroidBridge.shareWhatsApp === "function") {
      window.AndroidBridge.shareWhatsApp(text);
      return;
    }
    window.open("https://wa.me/?text=" + encodeURIComponent(text), "_blank", "noopener,noreferrer");
  }

  function parseNum(s) {
    if (typeof s !== "string") return NaN;
    const t = s.trim().replace(/\s+/g, "");
    if (!t) return NaN;
    const lastComma = t.lastIndexOf(",");
    const lastDot = t.lastIndexOf(".");
    let normalized = t;
    if (lastComma >= 0 && lastDot >= 0) {
      if (lastComma > lastDot) {
        normalized = t.replace(/\./g, "").replace(",", ".");
      } else {
        normalized = t.replace(/,/g, "");
      }
    } else if (lastComma >= 0) {
      normalized = t.replace(",", ".");
    } else if (/^-?\d{1,3}(\.\d{3})+$/.test(t) || (t.match(/\./g) || []).length > 1) {
      normalized = t.replace(/\./g, "");
    }
    const v = parseFloat(normalized);
    return Number.isFinite(v) ? v : NaN;
  }

  // ===========================================================================
  // Automatic Daily Market Indicators (Banco Central do Brasil: USD PTAX & IPCA)
  // ===========================================================================
  const MARKET_KEY = "gr14a_market_v1";
  let marketData = {
    usd: null,
    usdDate: "",
    ipcaMonth: null,
    ipcaMonthRef: "",
    ipca12m: null,
    updatedDay: "",
    loading: false,
  };

  try {
    const cachedMkt = JSON.parse(localStorage.getItem(MARKET_KEY) || "null");
    if (cachedMkt && typeof cachedMkt === "object") {
      marketData = Object.assign(marketData, cachedMkt, { loading: false });
    }
  } catch (_) {}

  const nativeHttpPending = {};
  let nativeReqSeq = 1;
  window.__gr14aNativeHttpCb = function (reqId, body) {
    const cb = nativeHttpPending[reqId];
    if (cb) {
      delete nativeHttpPending[reqId];
      cb(body);
    }
  };

  function fetchJson(url) {
    if (window.AndroidBridge && typeof window.AndroidBridge.fetchUrl === "function") {
      return new Promise((resolve, reject) => {
        const id = "r" + nativeReqSeq++;
        const timer = setTimeout(() => {
          delete nativeHttpPending[id];
          reject(new Error("timeout"));
        }, 9000);
        nativeHttpPending[id] = (raw) => {
          clearTimeout(timer);
          try {
            if (!raw) return reject(new Error("empty"));
            resolve(JSON.parse(raw));
          } catch (e) {
            reject(e);
          }
        };
        window.AndroidBridge.fetchUrl(id, url);
      });
    }
    return fetch(url).then((r) => {
      if (!r.ok) throw new Error("HTTP " + r.status);
      return r.json();
    });
  }

  function todayIsoDate() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  }

  async function refreshMarketIndicators(force) {
    if (marketData.loading) return;
    const today = todayIsoDate();
    if (!force && marketData.updatedDay === today && marketData.usd && marketData.ipca12m !== null) {
      return;
    }

    marketData.loading = true;
    updateMarketDomIfVisible();

    if (window.location.hostname === "127.0.0.1" || window.location.hostname === "localhost") {
      try {
        const loc = await fetch("./local-market.json", { cache: "no-store" }).then((r) => r.json());
        if (loc && loc.usd) {
          marketData.usd = loc.usd;
          marketData.usdDate = loc.usdDate;
          marketData.ipcaMonth = loc.ipcaMonth;
          marketData.ipcaMonthRef = loc.ipcaMonthRef;
          marketData.ipca12m = loc.ipca12m;
          marketData.loading = false;
          marketData.updatedDay = today;
          updateMarketDomIfVisible();
          return;
        }
      } catch (_) {}
    }

    let gotAny = false;

    // 1. Fetch USD (Try AwesomeAPI live spot first, fallback to Official Banco Central PTAX sgs.1)
    try {
      const spot = await fetchJson("https://economia.awesomeapi.com.br/json/last/USD-BRL");
      const bid = spot && spot.USDBRL ? parseFloat(spot.USDBRL.bid) : NaN;
      if (Number.isFinite(bid) && bid > 0) {
        marketData.usd = bid;
        const dt = new Date();
        marketData.usdDate = `${String(dt.getDate()).padStart(2, "0")}/${String(dt.getMonth() + 1).padStart(2, "0")}`;
        gotAny = true;
      }
    } catch (_) {}

    if (!gotAny || !marketData.usd) {
      try {
        const bcbUsd = await fetchJson(
          "https://api.bcb.gov.br/dados/serie/bcdata.sgs.1/dados/ultimos/1?formato=json"
        );
        if (Array.isArray(bcbUsd) && bcbUsd.length > 0) {
          const val = parseFloat(String(bcbUsd[0].valor).replace(",", "."));
          if (Number.isFinite(val) && val > 0) {
            marketData.usd = val;
            marketData.usdDate = String(bcbUsd[0].data || "").slice(0, 5);
            gotAny = true;
          }
        }
      } catch (_) {}
    }

    // 2. Fetch Official IPCA:
    // Primary: Official IBGE SIDRA CDN API (Cloudflare 200 OK, monthly id=63 + 12m id=2265)
    // Fallback 1: BrasilAPI CDN (Cloudflare 200 OK)
    // Fallback 2: Banco Central SGS 433
    let gotIpca = false;
    try {
      const ibge = await fetchJson(
        "https://servicodados.ibge.gov.br/api/v3/agregados/1737/periodos/-1/variaveis/63%7C2265?localidades=N1%5Ball%5D"
      );
      if (Array.isArray(ibge) && ibge.length > 0) {
        for (const item of ibge) {
          const serieObj =
            item &&
            item.resultados &&
            item.resultados[0] &&
            item.resultados[0].series &&
            item.resultados[0].series[0] &&
            item.resultados[0].series[0].serie;
          if (!serieObj) continue;
          const periodKey = Object.keys(serieObj)[0]; // e.g. "202610"
          const val = parseFloat(String(serieObj[periodKey]).replace(",", "."));
          if (!Number.isFinite(val)) continue;
          if (periodKey && periodKey.length === 6) {
            marketData.ipcaMonthRef = `${periodKey.slice(4, 6)}/${periodKey.slice(0, 4)}`;
          }
          if (String(item.id) === "63") {
            marketData.ipcaMonth = val;
          } else if (String(item.id) === "2265") {
            marketData.ipca12m = val;
            gotIpca = true;
          }
        }
        if (gotIpca) gotAny = true;
      }
    } catch (_) {}

    if (!gotIpca) {
      try {
        const brApi = await fetchJson("https://brasilapi.com.br/api/taxas/v1/IPCA");
        const val12 = brApi && brApi.valor !== undefined ? parseFloat(String(brApi.valor).replace(",", ".")) : NaN;
        if (Number.isFinite(val12)) {
          marketData.ipca12m = val12;
          gotIpca = true;
          gotAny = true;
        }
      } catch (_) {}
    }

    if (!gotIpca) {
      try {
        const bcbIpca = await fetchJson(
          "https://api.bcb.gov.br/dados/serie/bcdata.sgs.433/dados/ultimos/12?formato=json"
        );
        if (Array.isArray(bcbIpca) && bcbIpca.length > 0) {
          let acc = 1;
          for (const row of bcbIpca) {
            const mRate = parseFloat(String(row.valor).replace(",", "."));
            if (Number.isFinite(mRate)) {
              acc *= 1 + mRate / 100;
            }
          }
          const lastRow = bcbIpca[bcbIpca.length - 1];
          const lastVal = parseFloat(String(lastRow.valor).replace(",", "."));
          marketData.ipca12m = (acc - 1) * 100;
          marketData.ipcaMonth = Number.isFinite(lastVal) ? lastVal : null;
          marketData.ipcaMonthRef = String(lastRow.data || "").slice(3, 10);
          gotAny = true;
        }
      } catch (_) {}
    }

    marketData.loading = false;
    if (gotAny) {
      if (marketData.usd && marketData.ipca12m !== null) {
        marketData.updatedDay = today;
      }
      try {
        localStorage.setItem(
          MARKET_KEY,
          JSON.stringify({
            usd: marketData.usd,
            usdDate: marketData.usdDate,
            ipcaMonth: marketData.ipcaMonth,
            ipcaMonthRef: marketData.ipcaMonthRef,
            ipca12m: marketData.ipca12m,
            updatedDay: marketData.updatedDay,
          })
        );
      } catch (_) {}
    }
    updateMarketDomIfVisible();
  }

  function updateMarketDomIfVisible() {
    const usdValEl = document.getElementById("mktUsdVal");
    const usdMetaEl = document.getElementById("mktUsdMeta");
    const ipcaValEl = document.getElementById("mktIpcaVal");
    const ipcaMetaEl = document.getElementById("mktIpcaMeta");
    if (!usdValEl || !ipcaValEl) return;

    usdValEl.textContent = marketData.usd
      ? "R$ " + engine.formatNumber(marketData.usd, 4)
      : marketData.loading
      ? "Buscando..."
      : "Sem rede";
    usdMetaEl.textContent = marketData.usd
      ? `Atualizado ${marketData.usdDate || "hoje"} • toque p/ visor`
      : "Conecte à internet p/ atualizar";

    ipcaValEl.textContent =
      marketData.ipca12m !== null
        ? engine.formatNumber(marketData.ipca12m, 2) + "%"
        : marketData.loading
        ? "Buscando..."
        : "Sem rede";
    ipcaMetaEl.textContent =
      marketData.ipcaMonth !== null
        ? `Mês (${marketData.ipcaMonthRef}): ${engine.formatNumber(marketData.ipcaMonth, 2)}% • toque p/ visor`
        : "IPCA Oficial Banco Central";
  }

  // ===========================================================================
  // Mesa Auto — Dealership & Used-Car Sales Manager Desk (0km Varejo, Venda Direta & Seminovos)
  // ===========================================================================
  const AUTO_CFG_KEY = "gr14a_auto_cfg_v4";
  const AUTO_DEAL_KEY = "gr14a_auto_deal_v4";
  const AUTO_SAVED_KEY = "gr14a_auto_saved_v4";

  function getDefaultAutoConfig() {
    return {
      vdCommPct: 4.0,
      tacValue: 950,
      iofPct: 2.38,
      banks: [
        { name: "Montadora", baseRate: 0.99 },
        { name: "Santander", baseRate: 1.59 },
        { name: "Itaú", baseRate: 1.65 },
        { name: "BV", baseRate: 1.69 },
      ],
    };
  }

  function getDefaultAutoDeal() {
    return {
      deskTab: "MAIN", // "MAIN" | "TRADE" | "TARGET" | "DUEL"
      segment: "0KM", // "0KM" | "VD" | "SEMINOVO"
      // 0km Varejo
      tablePrice: "129900",
      cost0km: "120800",
      discountUnit: "BRL", // "BRL" | "PCT"
      discount: "2000",
      down0km: "45000",
      // Venda Direta (VD)
      vdTablePrice: "129900",
      vdDiscUnit: "PCT", // "PCT" | "BRL"
      vdDiscount: "10,0",
      vdCommUnit: "PCT", // "PCT" | "BRL"
      vdCommInput: "4,0",
      downVd: "45000",
      // Seminovo
      usedSale: "89900",
      usedCost: "78500",
      usedDiscUnit: "BRL", // "BRL" | "PCT"
      usedDiscount: "0",
      downUsed: "30000",
      // Common Financing & Deal Extras
      ratePct: "1,59",
      bankIdx: 1,
      term: "48",
      balloonOn: false,
      balloonPct: 30,
      includeFees: true,
      bonusUnit: "BRL", // "BRL" | "PCT"
      bonusInput: "3000",
      returnUnit: "BRL", // "BRL" | "PCT"
      returnInput: "2000",
      courtesyInput: "1500",
      // Sub-desk 2: Trade-In (Troca c/ Usado — Avaliação vs. Pago & Quitação)
      tradeActive: false,
      tradeCashDown: "15000",
      tradeAppraisal: "52000",
      tradeAllowance: "56000",
      tradePayoff: "0",
      // Sub-desk 3: Reverse Target PMT (Chegar na Parcela do Cliente)
      targetPmtInput: "1790",
      minProfitFloor: "2000",
      // Sub-desk 4: Taxa 0% Montadora vs. Banco c/ Bônus & Retorno
      duelDiscA: "0",
      duelRateA: "0,00",
      duelTermA: "24",
      duelSubsidyA: "3000",
      duelBonusA: "0",
    };
  }

  let autoConfig = getDefaultAutoConfig();
  let autoDeal = getDefaultAutoDeal();
  let autoSavedDeals = [];
  let autoConfigOpen = false;
  let autoSavedOpen = false;

  try {
    const rawCfg = JSON.parse(localStorage.getItem(AUTO_CFG_KEY) || "null");
    if (rawCfg && typeof rawCfg === "object") {
      const def = getDefaultAutoConfig();
      autoConfig = {
        vdCommPct: Number.isFinite(Number(rawCfg.vdCommPct)) ? Number(rawCfg.vdCommPct) : def.vdCommPct,
        tacValue: Number.isFinite(Number(rawCfg.tacValue)) ? Number(rawCfg.tacValue) : def.tacValue,
        iofPct: Number.isFinite(Number(rawCfg.iofPct)) ? Number(rawCfg.iofPct) : def.iofPct,
        banks: Array.isArray(rawCfg.banks) && rawCfg.banks.length === 4 ? rawCfg.banks : def.banks,
      };
    }
  } catch (_) {}

  try {
    const rawDeal = JSON.parse(localStorage.getItem(AUTO_DEAL_KEY) || "null");
    if (rawDeal && typeof rawDeal === "object") {
      autoDeal = Object.assign(getDefaultAutoDeal(), rawDeal);
    }
  } catch (_) {}

  try {
    const rawSaved = JSON.parse(localStorage.getItem(AUTO_SAVED_KEY) || "null");
    if (Array.isArray(rawSaved)) {
      autoSavedDeals = rawSaved.slice(0, 6);
    }
  } catch (_) {}

  function saveAutoConfig() {
    try {
      localStorage.setItem(AUTO_CFG_KEY, JSON.stringify(autoConfig));
    } catch (_) {}
  }

  function saveAutoDeal() {
    try {
      localStorage.setItem(AUTO_DEAL_KEY, JSON.stringify(autoDeal));
    } catch (_) {}
  }

  function saveAutoSavedList() {
    try {
      localStorage.setItem(AUTO_SAVED_KEY, JSON.stringify(autoSavedDeals));
    } catch (_) {}
  }

  function computeAutoDealSnapshot(overrides) {
    const ov = overrides || {};
    const seg = autoDeal.segment; // "0KM" | "VD" | "SEMINOVO"
    let salePrice = 0;
    let vehicleCost = 0;
    let manualDownPayment = 0;
    let tablePrice = 0;
    let discountAmount = 0;
    let frontMargin = 0;
    let frontLabel = "Carro";

    if (seg === "0KM") {
      tablePrice = Math.max(0, parseNum(String(autoDeal.tablePrice)) || 0);
      vehicleCost = Math.max(0, parseNum(String(autoDeal.cost0km)) || 0);
      const rawDisc = Math.max(0, parseNum(String(autoDeal.discount)) || 0);
      discountAmount =
        ov.discountAmountOverride !== undefined
          ? Math.max(0, ov.discountAmountOverride)
          : autoDeal.discountUnit === "PCT"
          ? tablePrice * (rawDisc / 100)
          : rawDisc;
      salePrice = Math.max(0, tablePrice - discountAmount);
      frontMargin = salePrice - vehicleCost;
      frontLabel = "Margem Carro";
      manualDownPayment = Math.max(0, parseNum(String(autoDeal.down0km)) || 0);
    } else if (seg === "VD") {
      tablePrice = Math.max(0, parseNum(String(autoDeal.vdTablePrice)) || 0);
      const rawVdDisc = Math.max(0, parseNum(String(autoDeal.vdDiscount)) || 0);
      discountAmount =
        ov.discountAmountOverride !== undefined
          ? Math.max(0, ov.discountAmountOverride)
          : autoDeal.vdDiscUnit === "PCT"
          ? tablePrice * (rawVdDisc / 100)
          : rawVdDisc;
      salePrice = Math.max(0, tablePrice - discountAmount);
      const rawVdComm = Math.max(0, parseNum(String(autoDeal.vdCommInput)) || 0);
      frontMargin =
        autoDeal.vdCommUnit === "PCT" ? salePrice * (rawVdComm / 100) : rawVdComm;
      vehicleCost = salePrice - frontMargin;
      frontLabel = "Comissão VD";
      manualDownPayment = Math.max(0, parseNum(String(autoDeal.downVd)) || 0);
    } else {
      tablePrice = Math.max(0, parseNum(String(autoDeal.usedSale)) || 0);
      vehicleCost = Math.max(0, parseNum(String(autoDeal.usedCost)) || 0);
      const rawUsedDisc = Math.max(0, parseNum(String(autoDeal.usedDiscount)) || 0);
      discountAmount =
        ov.discountAmountOverride !== undefined
          ? Math.max(0, ov.discountAmountOverride)
          : autoDeal.usedDiscUnit === "PCT"
          ? tablePrice * (rawUsedDisc / 100)
          : rawUsedDisc;
      salePrice = Math.max(0, tablePrice - discountAmount);
      frontMargin = salePrice - vehicleCost;
      frontLabel = "Margem Carro";
      manualDownPayment = Math.max(0, parseNum(String(autoDeal.downUsed)) || 0);
    }

    // Structured Trade-In Calculation (Troca c/ Usado)
    const tradeActive = Boolean(autoDeal.tradeActive);
    const tradeCashDown = Math.max(0, parseNum(String(autoDeal.tradeCashDown)) || 0);
    const tradeAppraisal = Math.max(0, parseNum(String(autoDeal.tradeAppraisal)) || 0);
    const tradeAllowance = Math.max(0, parseNum(String(autoDeal.tradeAllowance)) || 0);
    const tradePayoff = Math.max(0, parseNum(String(autoDeal.tradePayoff)) || 0);
    const tradeNetCredit = tradeAllowance - tradePayoff; // can be negative if payoff > allowance
    const tradeSpread = tradeActive ? tradeAppraisal - tradeAllowance : 0; // <0 = Over/Estouro, >0 = Ganho extra

    let downPayment = manualDownPayment;
    let negativeEquityExtra = 0;
    if (ov.downPaymentOverride !== undefined) {
      downPayment = Math.max(0, ov.downPaymentOverride);
    } else if (tradeActive) {
      const combinedEntry = tradeCashDown + tradeNetCredit;
      if (combinedEntry >= 0) {
        downPayment = combinedEntry;
      } else {
        downPayment = 0;
        negativeEquityExtra = Math.abs(combinedEntry);
      }
    }

    const rawBalance = Math.max(0, salePrice - downPayment) + negativeEquityExtra;
    const changeBack =
      negativeEquityExtra === 0 && downPayment > salePrice ? downPayment - salePrice : 0;

    let financedPrincipal = rawBalance;
    if (rawBalance > 0 && autoDeal.includeFees) {
      financedPrincipal =
        (rawBalance + (autoConfig.tacValue || 0)) * (1 + (autoConfig.iofPct || 0) / 100);
    }

    const bankIdx =
      autoDeal.bankIdx !== null && autoDeal.bankIdx >= 0 && autoDeal.bankIdx < 4
        ? Number(autoDeal.bankIdx)
        : -1;
    const bankName =
      bankIdx >= 0 && autoConfig.banks[bankIdx] ? autoConfig.banks[bankIdx].name : "Personalizado";
    const appliedRatePct =
      ov.ratePctOverride !== undefined
        ? Math.max(0, ov.ratePctOverride)
        : Math.max(0, parseNum(String(autoDeal.ratePct)) || 0);

    const rawBonus = Math.max(0, parseNum(String(autoDeal.bonusInput)) || 0);
    const bonusValue =
      seg !== "SEMINOVO" && autoDeal.bonusUnit === "PCT"
        ? salePrice * (rawBonus / 100)
        : rawBonus;

    const rawReturn = Math.max(0, parseNum(String(autoDeal.returnInput)) || 0);
    const bankReturnValue = ov.zeroReturnOverride
      ? 0
      : autoDeal.returnUnit === "PCT"
      ? financedPrincipal > 0
        ? financedPrincipal * (rawReturn / 100)
        : 0
      : rawReturn;

    const parsedTerm =
      ov.termOverride !== undefined
        ? ov.termOverride
        : parseInt(String(autoDeal.term).trim(), 10);
    const term = Number.isFinite(parsedTerm) && parsedTerm >= 1 ? Math.min(240, parsedTerm) : 1;
    const balloonValue =
      autoDeal.balloonOn && financedPrincipal > 0
        ? Math.min(financedPrincipal * 0.8, salePrice * ((autoDeal.balloonPct || 30) / 100))
        : 0;

    let pmt = 0;
    if (financedPrincipal > 0) {
      if (appliedRatePct <= 0) {
        pmt = Math.max(0, (financedPrincipal - balloonValue) / term);
      } else {
        const r = appliedRatePct / 100;
        const pvNet = financedPrincipal - balloonValue * Math.pow(1 + r, -term);
        pmt = (pvNet * r) / (1 - Math.pow(1 + r, -term));
      }
    }

    const courtesiesCost = Math.max(0, parseNum(String(autoDeal.courtesyInput)) || 0);
    const profitBeforeTrade = frontMargin + bonusValue + bankReturnValue - courtesiesCost;
    const netProfit = profitBeforeTrade + tradeSpread;
    const netPct = salePrice > 0 ? (netProfit / salePrice) * 100 : 0;
    const minFloorVal = Math.max(0, parseNum(String(autoDeal.minProfitFloor)) || 0);
    const maxTradeBreakEven = Math.max(0, tradeAppraisal + profitBeforeTrade);
    const maxTradeWithFloor = Math.max(0, tradeAppraisal + profitBeforeTrade - minFloorVal);

    return {
      seg,
      tablePrice,
      discountAmount,
      salePrice,
      vehicleCost,
      frontMargin,
      frontLabel,
      downPayment,
      negativeEquityExtra,
      tradeActive,
      tradeCashDown,
      tradeAppraisal,
      tradeAllowance,
      tradePayoff,
      tradeNetCredit,
      tradeSpread,
      profitBeforeTrade,
      maxTradeBreakEven,
      maxTradeWithFloor,
      minFloorVal,
      rawBalance,
      changeBack,
      financedPrincipal,
      bankName,
      bankIdx,
      appliedRatePct,
      bonusValue,
      bankReturnValue,
      term,
      balloonValue,
      pmt,
      courtesiesCost,
      netProfit,
      netPct,
    };
  }

  function solveAutoTargetPmtPaths(baseSnap) {
    const targetPmt = Math.max(1, parseNum(String(autoDeal.targetPmtInput)) || 0);
    const floor = baseSnap.minFloorVal;

    // Path 1: Solve by Discount (varying discountAmount in [0, tablePrice])
    let pathDisc = { feasible: false };
    if (baseSnap.tablePrice > 0) {
      const snapZeroDisc = computeAutoDealSnapshot({ discountAmountOverride: 0 });
      const snapFullDisc = computeAutoDealSnapshot({ discountAmountOverride: baseSnap.tablePrice });
      if (targetPmt >= snapZeroDisc.pmt) {
        pathDisc = {
          feasible: true,
          alreadyFitsNoDisc: true,
          reqDiscount: 0,
          extraDiscount: -baseSnap.discountAmount,
          newSalePrice: snapZeroDisc.salePrice,
          netProfit: snapZeroDisc.netProfit,
          meetsFloor: snapZeroDisc.netProfit >= floor,
        };
      } else if (targetPmt > snapFullDisc.pmt) {
        let lo = 0;
        let hi = baseSnap.tablePrice;
        for (let i = 0; i < 45; i++) {
          const mid = (lo + hi) / 2;
          const s = computeAutoDealSnapshot({ discountAmountOverride: mid });
          if (s.pmt > targetPmt) lo = mid;
          else hi = mid;
        }
        const solved = computeAutoDealSnapshot({ discountAmountOverride: hi });
        pathDisc = {
          feasible: true,
          alreadyFitsNoDisc: false,
          reqDiscount: solved.discountAmount,
          extraDiscount: solved.discountAmount - baseSnap.discountAmount,
          newSalePrice: solved.salePrice,
          netProfit: solved.netProfit,
          meetsFloor: solved.netProfit >= floor,
        };
      }
    }

    // Path 2: Solve by Down Payment (varying downPayment in [0, salePrice + negativeEquityExtra])
    let pathDown = { feasible: false };
    const maxNeedDown = baseSnap.salePrice + baseSnap.negativeEquityExtra;
    if (maxNeedDown > 0) {
      const snapZeroDown = computeAutoDealSnapshot({ downPaymentOverride: 0 });
      if (targetPmt >= snapZeroDown.pmt) {
        pathDown = {
          feasible: true,
          reqDown: 0,
          extraDown: -baseSnap.downPayment,
          netProfit: snapZeroDown.netProfit,
          meetsFloor: snapZeroDown.netProfit >= floor,
        };
      } else {
        let lo = 0;
        let hi = maxNeedDown;
        for (let i = 0; i < 45; i++) {
          const mid = (lo + hi) / 2;
          const s = computeAutoDealSnapshot({ downPaymentOverride: mid });
          if (s.pmt > targetPmt) lo = mid;
          else hi = mid;
        }
        const solved = computeAutoDealSnapshot({ downPaymentOverride: hi });
        pathDown = {
          feasible: true,
          reqDown: solved.downPayment,
          extraDown: solved.downPayment - baseSnap.downPayment,
          netProfit: solved.netProfit,
          meetsFloor: solved.netProfit >= floor,
        };
      }
    }

    // Path 3: Solve by Monthly Interest Rate (varying ratePct in [0, 15])
    let pathRate = { feasible: false, minPossiblePmt: 0 };
    if (baseSnap.financedPrincipal > 0) {
      const snapZeroRate = computeAutoDealSnapshot({ ratePctOverride: 0 });
      const snapZeroRateNoRet = computeAutoDealSnapshot({
        ratePctOverride: 0,
        zeroReturnOverride: true,
      });
      if (targetPmt < snapZeroRate.pmt - 0.01) {
        pathRate = {
          feasible: false,
          minPossiblePmt: snapZeroRate.pmt,
          profitAtZeroRateNoRet: snapZeroRateNoRet.netProfit,
        };
      } else {
        const snapHighRate = computeAutoDealSnapshot({ ratePctOverride: 15 });
        if (targetPmt >= snapHighRate.pmt) {
          pathRate = {
            feasible: true,
            reqRate: 15,
            netProfitWithRet: snapHighRate.netProfit,
            netProfitNoRet: snapZeroRateNoRet.netProfit,
            meetsFloor: snapHighRate.netProfit >= floor,
          };
        } else {
          let lo = 0;
          let hi = 15;
          for (let i = 0; i < 45; i++) {
            const mid = (lo + hi) / 2;
            const s = computeAutoDealSnapshot({ ratePctOverride: mid });
            if (s.pmt > targetPmt) hi = mid;
            else lo = mid;
          }
          const solved = computeAutoDealSnapshot({ ratePctOverride: lo });
          const solvedNoRet = computeAutoDealSnapshot({
            ratePctOverride: lo,
            zeroReturnOverride: true,
          });
          pathRate = {
            feasible: true,
            reqRate: solved.appliedRatePct,
            netProfitWithRet: solved.netProfit,
            netProfitNoRet: solvedNoRet.netProfit,
            meetsFloor: solved.netProfit >= floor,
          };
        }
      }
    }

    return { targetPmt, floor, pathDisc, pathDown, pathRate };
  }

  function computeAutoDuelComparison(baseSnap) {
    const discA = Math.max(0, parseNum(String(autoDeal.duelDiscA)) || 0);
    const saleA = Math.max(0, baseSnap.tablePrice - discA);
    const rawVdComm = Math.max(0, parseNum(String(autoDeal.vdCommInput)) || 0);
    const frontA =
      baseSnap.seg === "VD"
        ? autoDeal.vdCommUnit === "PCT"
          ? saleA * (rawVdComm / 100)
          : rawVdComm
        : saleA - baseSnap.vehicleCost;

    const rawBalA = Math.max(0, saleA - baseSnap.downPayment) + baseSnap.negativeEquityExtra;
    const finA =
      rawBalA > 0 && autoDeal.includeFees
        ? (rawBalA + (autoConfig.tacValue || 0)) * (1 + (autoConfig.iofPct || 0) / 100)
        : rawBalA;

    const rateA = Math.max(0, parseNum(String(autoDeal.duelRateA)) || 0);
    const parsedTermA = parseInt(String(autoDeal.duelTermA).trim(), 10);
    const termA = Number.isFinite(parsedTermA) && parsedTermA >= 1 ? Math.min(240, parsedTermA) : 24;

    let pmtA = 0;
    if (finA > 0) {
      if (rateA <= 0) {
        pmtA = finA / termA;
      } else {
        const r = rateA / 100;
        pmtA = (finA * r) / (1 - Math.pow(1 + r, -termA));
      }
    }

    const subsidyA = Math.max(0, parseNum(String(autoDeal.duelSubsidyA)) || 0);
    const bonusA = Math.max(0, parseNum(String(autoDeal.duelBonusA)) || 0);
    const profitA = frontA + bonusA - subsidyA - baseSnap.courtesiesCost + baseSnap.tradeSpread;
    const clientTotalA = baseSnap.downPayment + pmtA * termA;

    // Option B = Current Main Desk Deal (Bank + Discount + Factory Bonus + Bank Return)
    const profitB = baseSnap.netProfit;
    const clientTotalB =
      baseSnap.downPayment + baseSnap.pmt * baseSnap.term + baseSnap.balloonValue;

    return {
      optA: {
        disc: discA,
        sale: saleA,
        fin: finA,
        rate: rateA,
        term: termA,
        pmt: pmtA,
        subsidy: subsidyA,
        bonus: bonusA,
        profit: profitA,
        clientTotal: clientTotalA,
      },
      optB: {
        disc: baseSnap.discountAmount,
        sale: baseSnap.salePrice,
        fin: baseSnap.financedPrincipal,
        rate: baseSnap.appliedRatePct,
        term: baseSnap.term,
        pmt: baseSnap.pmt,
        balloon: baseSnap.balloonValue,
        bonus: baseSnap.bonusValue,
        ret: baseSnap.bankReturnValue,
        bankName: baseSnap.bankName,
        profit: profitB,
        clientTotal: clientTotalB,
      },
      storeDiffBMinusA: profitB - profitA,
    };
  }

  function escapeHtml(s) {
    return String(s || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function renderAutoModal() {
    if (autoConfigOpen) {
      const bankRowsHtml = autoConfig.banks
        .map(
          (b, idx) => `
          <div class="auto-cfg-row">
            <input class="auto-cfg-name" data-cfg-bname="${idx}" type="text" maxlength="16" value="${escapeHtml(b.name)}" />
            <span>Taxa padrão (%):</span>
            <input class="auto-cfg-num" data-cfg-brate="${idx}" data-numfmt="pct" data-padlabel="Taxa ${escapeHtml(b.name)}" type="text" readonly inputmode="none" value="${engine.formatNumber(b.baseRate, 2)}" />
          </div>
        `
        )
        .join("");

      modalBody.innerHTML = `
        <div class="auto-desk">
          <div class="auto-topbar">
            <strong style="font-size:0.8rem; color:#f8fafc;">Tabelas Padrão da Loja (Salvo no aparelho)</strong>
            <div class="auto-top-actions">
              <button id="autoCfgBackBtn" class="auto-btn-secondary" type="button">Voltar à Mesa</button>
            </div>
          </div>

          <div class="auto-lower-split">
            <div class="auto-left-stack">
              <div class="auto-cfg-grid" style="flex:1; min-height:0; overflow-y:auto; align-content:start;">
                <div class="auto-group">
                  <div class="auto-group-head"><span>VD e Custos do Contrato</span></div>
                  <div class="auto-cfg-row">
                    <span>Comissão VD Padrão (%):</span>
                    <input id="cfgVdComm" class="auto-cfg-num" data-numfmt="pct" data-padlabel="Comissão VD (%)" type="text" readonly inputmode="none" value="${engine.formatNumber(autoConfig.vdCommPct, 2)}" />
                  </div>
                  <div class="auto-cfg-row">
                    <span>Tarifas / TAC (R$):</span>
                    <input id="cfgTacVal" class="auto-cfg-num" data-numfmt="brl" data-padlabel="TAC / Registro (R$)" type="text" readonly inputmode="none" value="${engine.formatNumber(autoConfig.tacValue, 2)}" />
                  </div>
                  <div class="auto-cfg-row">
                    <span>IOF Médio (%):</span>
                    <input id="cfgIofPct" class="auto-cfg-num" data-numfmt="pct" data-padlabel="IOF Médio (%)" type="text" readonly inputmode="none" value="${engine.formatNumber(autoConfig.iofPct, 2)}" />
                  </div>
                  <div style="font-size:0.61rem; color:#64748b; line-height:1.3; margin-top:2px;">
                    TAC e IOF entram quando <strong>+ IOF / TAC</strong> estiver ativo.
                  </div>
                </div>

                <div class="auto-group">
                  <div class="auto-group-head"><span>Atalhos de Bancos e Taxa Base</span></div>
                  ${bankRowsHtml}
                </div>
              </div>

              <div class="auto-actions-bar">
                <span style="font-size:0.65rem; color:#94a3b8;">Selecione um campo e ajuste no teclado ao lado.</span>
                <button id="autoCfgSaveBtn" class="auto-btn-primary" type="button">Salvar Tabelas</button>
              </div>
            </div>

            <div class="auto-pad-dock">
              <div class="auto-pad-head">
                <span>Teclado</span>
                <strong id="autoCfgPadLabel"></strong>
              </div>
              <div id="autoCfgPad" class="inline-numpad docked-pad"></div>
            </div>
          </div>
        </div>
      `;

      const numInputs = Array.from(modalBody.querySelectorAll(".auto-cfg-num"));
      setupInlineNumpad(numInputs, document.getElementById("autoCfgPad"), null, null, {
        docked: true,
        activeLabelEl: document.getElementById("autoCfgPadLabel"),
      });

      const persistFromCfgDom = () => {
        const vdc = parseNum(document.getElementById("cfgVdComm").value);
        const tac = parseNum(document.getElementById("cfgTacVal").value);
        const iof = parseNum(document.getElementById("cfgIofPct").value);

        if (Number.isFinite(vdc) && vdc >= 0 && vdc < 40) {
          autoConfig.vdCommPct = vdc;
          if (autoDeal.vdCommUnit === "PCT") {
            autoDeal.vdCommInput = engine.formatNumber(vdc, 1);
          }
        }
        if (Number.isFinite(tac) && tac >= 0) autoConfig.tacValue = tac;
        if (Number.isFinite(iof) && iof >= 0 && iof < 25) autoConfig.iofPct = iof;

        modalBody.querySelectorAll("[data-cfg-bname]").forEach((el) => {
          const i = parseInt(el.dataset.cfgBname, 10);
          const v = el.value.trim();
          if (autoConfig.banks[i] && v) autoConfig.banks[i].name = v;
        });
        modalBody.querySelectorAll("[data-cfg-brate]").forEach((el) => {
          const i = parseInt(el.dataset.cfgBrate, 10);
          const v = parseNum(el.value);
          if (autoConfig.banks[i] && Number.isFinite(v) && v >= 0) autoConfig.banks[i].baseRate = v;
        });
        saveAutoConfig();
      };

      document.getElementById("autoCfgSaveBtn").addEventListener("click", () => {
        haptic();
        persistFromCfgDom();
        if (autoDeal.bankIdx >= 0 && autoConfig.banks[autoDeal.bankIdx]) {
          autoDeal.ratePct = engine.formatNumber(autoConfig.banks[autoDeal.bankIdx].baseRate, 2);
        }
        saveAutoDeal();
        autoConfigOpen = false;
        renderAutoModal();
      });

      document.getElementById("autoCfgBackBtn").addEventListener("click", () => {
        haptic();
        autoConfigOpen = false;
        renderAutoModal();
      });
      return;
    }

    if (autoSavedOpen) {
      const rowsHtml =
        autoSavedDeals.length > 0
          ? autoSavedDeals
              .map(
                (sd, idx) => `
                <div class="auto-saved-item" data-saved-idx="${idx}">
                  <span><strong>${escapeHtml(sd.title)}</strong> • ${escapeHtml(sd.clientLine)}</span>
                  <strong style="font-family:monospace; color:${sd.netProfit >= 0 ? "#4ade80" : "#f87171"};">Líq: R$ ${engine.formatNumber(sd.netProfit, 2)}</strong>
                </div>
              `
              )
              .join("")
          : `<div style="padding:18px 10px; text-align:center; color:#94a3b8; font-size:0.78rem;">Nenhuma ficha salva ainda. Na mesa principal, toque em <strong>Salvar Ficha</strong> para guardar simulações aqui.</div>`;

      modalBody.innerHTML = `
        <div class="auto-desk">
          <div class="auto-topbar">
            <strong style="font-size:0.8rem; color:#f8fafc;">Fichas Salvas Recentes (Toque para carregar na Mesa)</strong>
            <div class="auto-top-actions">
              ${autoSavedDeals.length > 0 ? `<button id="autoClearSavedBtn" class="auto-btn-secondary" type="button">Limpar Fichas</button>` : ""}
              <button id="autoSavedBackBtn" class="auto-btn-primary" type="button">Voltar à Mesa</button>
            </div>
          </div>
          <div class="auto-saved-strip" style="border-top:none; flex:1; min-height:0; overflow-y:auto;">
            ${rowsHtml}
          </div>
        </div>
      `;

      document.getElementById("autoSavedBackBtn").addEventListener("click", () => {
        haptic();
        autoSavedOpen = false;
        renderAutoModal();
      });

      const clearBtn = document.getElementById("autoClearSavedBtn");
      if (clearBtn) {
        clearBtn.addEventListener("click", () => {
          haptic();
          autoSavedDeals = [];
          saveAutoSavedList();
          renderAutoModal();
        });
      }

      modalBody.querySelectorAll("[data-saved-idx]").forEach((row) => {
        row.addEventListener("click", () => {
          const idx = parseInt(row.dataset.savedIdx, 10);
          const item = autoSavedDeals[idx];
          if (!item || !item.dealCopy) return;
          haptic();
          autoDeal = Object.assign(getDefaultAutoDeal(), item.dealCopy);
          saveAutoDeal();
          autoSavedOpen = false;
          renderAutoModal();
        });
      });
      return;
    }

    const deskTab = autoDeal.deskTab || "MAIN"; // "MAIN" | "TRADE" | "TARGET" | "DUEL"
    const seg = autoDeal.segment; // "0KM" | "VD" | "SEMINOVO"

    const buildDeskNavHtml = () => `
      <div class="auto-desk-nav">
        <button type="button" class="auto-desk-tab ${deskTab === "MAIN" ? "active" : ""}" data-desk-tab="MAIN">Mesa</button>
        <button type="button" class="auto-desk-tab ${deskTab === "TRADE" ? "active" : ""}" data-desk-tab="TRADE">🚗 Troca${autoDeal.tradeActive ? " ●" : ""}</button>
        <button type="button" class="auto-desk-tab ${deskTab === "TARGET" ? "active" : ""}" data-desk-tab="TARGET">🎯 Meta Parcela</button>
        <button type="button" class="auto-desk-tab ${deskTab === "DUEL" ? "active" : ""}" data-desk-tab="DUEL">⚖️ 0% vs Banco</button>
      </div>
    `;

    const bindCommonTopBarEvents = () => {
      modalBody.querySelectorAll("[data-desk-tab]").forEach((btn) => {
        btn.addEventListener("click", () => {
          haptic();
          autoDeal.deskTab = btn.dataset.deskTab;
          saveAutoDeal();
          renderAutoModal();
        });
      });
      const openSaved = document.getElementById("autoOpenSavedBtn");
      if (openSaved) {
        openSaved.addEventListener("click", () => {
          haptic();
          autoSavedOpen = true;
          renderAutoModal();
        });
      }
      const openCfg = document.getElementById("autoOpenCfgBtn");
      if (openCfg) {
        openCfg.addEventListener("click", () => {
          haptic();
          autoConfigOpen = true;
          renderAutoModal();
        });
      }
    };

    // =========================================================================
    // SUB-DESK 2: TROCA COM USADO (Avaliação Real, Valor Pago, Quitação e Teto)
    // =========================================================================
    if (deskTab === "TRADE") {
      modalBody.innerHTML = `
        <div class="auto-desk">
          <div class="auto-topbar">
            ${buildDeskNavHtml()}
            <div id="trdTopMeta" class="auto-submeta"></div>
            <div class="auto-top-actions">
              <button id="autoOpenSavedBtn" type="button" class="auto-btn-secondary">Fichas (${autoSavedDeals.length})</button>
              <button id="autoOpenCfgBtn" type="button" class="auto-btn-secondary">Tabelas</button>
            </div>
          </div>

          <div class="auto-lower-split">
            <div class="auto-left-stack">
              <div class="auto-inputs-grid-4">
                <div class="auto-field">
                  <div class="auto-field-head">
                    <label for="trdInpAppraisal">Avaliação Real / Estoque</label>
                  </div>
                  <input id="trdInpAppraisal" class="auto-input" data-numfmt="brl" data-padlabel="Avaliação Real" type="text" readonly inputmode="none" value="${escapeHtml(autoDeal.tradeAppraisal)}" />
                </div>

                <div class="auto-field">
                  <div class="auto-field-head">
                    <label for="trdInpAllowance">Pago na Proposta (R$)</label>
                  </div>
                  <input id="trdInpAllowance" class="auto-input" data-numfmt="brl" data-padlabel="Valor Pago Cliente" type="text" readonly inputmode="none" value="${escapeHtml(autoDeal.tradeAllowance)}" />
                </div>

                <div class="auto-field">
                  <div class="auto-field-head">
                    <label for="trdInpPayoff">Quitação / Débitos (R$)</label>
                  </div>
                  <input id="trdInpPayoff" class="auto-input" data-numfmt="brl" data-padlabel="Quitação Usado" type="text" readonly inputmode="none" value="${escapeHtml(autoDeal.tradePayoff)}" />
                </div>

                <div class="auto-field">
                  <div class="auto-field-head">
                    <label for="trdInpCash">Volta Dinheiro / PIX</label>
                  </div>
                  <input id="trdInpCash" class="auto-input" data-numfmt="brl" data-padlabel="Volta em Dinheiro" type="text" readonly inputmode="none" value="${escapeHtml(autoDeal.tradeCashDown)}" />
                </div>
              </div>

              <div class="auto-inputs-grid">
                <div class="auto-field">
                  <div class="auto-field-head">
                    <label for="trdInpBonus">Bônus Fábrica / Trade-In</label>
                  </div>
                  <input id="trdInpBonus" class="auto-input" data-numfmt="${seg !== "SEMINOVO" && autoDeal.bonusUnit === "PCT" ? "pct" : "brl"}" data-padlabel="Bônus Fábrica" type="text" readonly inputmode="none" value="${escapeHtml(autoDeal.bonusInput)}" />
                </div>

                <div class="auto-field">
                  <div class="auto-field-head">
                    <label for="trdInpCourtesy">Cortesias (R$)</label>
                  </div>
                  <input id="trdInpCourtesy" class="auto-input" data-numfmt="brl" data-padlabel="Cortesias" type="text" readonly inputmode="none" value="${escapeHtml(autoDeal.courtesyInput)}" />
                </div>

                <div class="auto-field">
                  <div class="auto-field-head">
                    <label for="trdInpFloor">Piso Mínimo Loja (R$)</label>
                  </div>
                  <input id="trdInpFloor" class="auto-input" data-numfmt="brl" data-padlabel="Piso Lucro Loja" type="text" readonly inputmode="none" value="${escapeHtml(autoDeal.minProfitFloor)}" />
                </div>
              </div>

              <div class="auto-summary-grid">
                <div class="auto-card-client">
                  <div class="auto-card-label">
                    <span>Entrada Gerada na Ficha</span>
                    <span id="trdStatusBadge"></span>
                  </div>
                  <div id="trdEntryMain" class="auto-main-val"></div>
                  <div id="trdEntryBreak" class="auto-breakdown"></div>
                </div>

                <div class="auto-card-manager">
                  <div class="auto-card-label">
                    <span>Impacto da Troca & Teto no Usado</span>
                    <span id="trdSpreadBadge"></span>
                  </div>
                  <div id="trdProfitMain" class="auto-main-val"></div>
                  <div id="trdProfitBreak" class="auto-breakdown"></div>
                </div>
              </div>

              <div class="auto-actions-bar">
                <div class="auto-actions-left">
                  <button id="trdToggleActiveBtn" type="button" class="auto-btn-secondary"></button>
                </div>
                <button id="trdConfirmGoMainBtn" type="button" class="auto-btn-primary">✓ Aplicar Troca na Mesa Principal</button>
              </div>
            </div>

            <div class="auto-pad-dock">
              <div class="auto-pad-head">
                <span>Campo:</span>
                <strong id="trdActiveFieldLabel"></strong>
              </div>
              <div id="trdInlinePad" class="inline-numpad docked-pad"></div>
            </div>
          </div>
        </div>
      `;

      bindCommonTopBarEvents();

      const inpAppraisal = document.getElementById("trdInpAppraisal");
      const inpAllowance = document.getElementById("trdInpAllowance");
      const inpPayoff = document.getElementById("trdInpPayoff");
      const inpCash = document.getElementById("trdInpCash");
      const inpBonus = document.getElementById("trdInpBonus");
      const inpCourtesy = document.getElementById("trdInpCourtesy");
      const inpFloor = document.getElementById("trdInpFloor");
      const toggleBtn = document.getElementById("trdToggleActiveBtn");

      const refreshTradeDom = () => {
        // Always preview live impact as if trade is active so manager sees exact numbers immediately
        const prevFlag = autoDeal.tradeActive;
        autoDeal.tradeActive = true;
        const sim = computeAutoDealSnapshot();
        autoDeal.tradeActive = prevFlag;

        const topMeta = document.getElementById("trdTopMeta");
        if (topMeta) {
          topMeta.innerHTML = `<span>Carro Novo: <strong>R$ ${engine.formatNumber(sim.salePrice, 2)}</strong></span><span>Gordura 0km: <strong>R$ ${engine.formatNumber(sim.profitBeforeTrade, 2)}</strong></span>`;
        }

        const statusBadge = document.getElementById("trdStatusBadge");
        if (statusBadge) {
          statusBadge.textContent = autoDeal.tradeActive ? "● ATIVA NA FICHA" : "PRÉVIA";
          statusBadge.style.color = autoDeal.tradeActive ? "#4ade80" : "#fbbf24";
        }

        const entryMain = document.getElementById("trdEntryMain");
        if (entryMain) {
          if (sim.negativeEquityExtra > 0) {
            entryMain.textContent = `Deságio +R$ ${engine.formatNumber(sim.negativeEquityExtra, 2)}`;
            entryMain.classList.add("neg");
          } else {
            entryMain.textContent = `R$ ${engine.formatNumber(sim.downPayment, 2)}`;
            entryMain.classList.remove("neg");
          }
        }

        const entryBreak = document.getElementById("trdEntryBreak");
        if (entryBreak) {
          entryBreak.innerHTML = [
            `<span>Líq. Usado: <strong>R$ ${engine.formatNumber(sim.tradeNetCredit, 2)}</strong></span>`,
            `<span>Volta PIX: <strong>R$ ${engine.formatNumber(sim.tradeCashDown, 2)}</strong></span>`,
            sim.financedPrincipal > 0
              ? `<span>Nova Parc.: <strong>${sim.term}x R$ ${engine.formatNumber(sim.pmt, 2)}</strong></span>`
              : `<span>Troco Cliente: <strong>R$ ${engine.formatNumber(sim.changeBack, 2)}</strong></span>`,
          ].join("");
        }

        const spreadBadge = document.getElementById("trdSpreadBadge");
        if (spreadBadge) {
          if (sim.tradeSpread < 0) {
            spreadBadge.textContent = `Estouro: -R$ ${engine.formatNumber(Math.abs(sim.tradeSpread), 2)}`;
            spreadBadge.style.color = "#f87171";
          } else if (sim.tradeSpread > 0) {
            spreadBadge.textContent = `Ganho Usado: +R$ ${engine.formatNumber(sim.tradeSpread, 2)}`;
            spreadBadge.style.color = "#4ade80";
          } else {
            spreadBadge.textContent = "Na Avaliação (0 a 0)";
            spreadBadge.style.color = "#94a3b8";
          }
        }

        const profitMain = document.getElementById("trdProfitMain");
        if (profitMain) {
          profitMain.textContent = `Lucro Final: R$ ${engine.formatNumber(sim.netProfit, 2)}`;
          profitMain.classList.toggle("pos", sim.netProfit >= sim.minFloorVal && sim.netProfit > 0);
          profitMain.classList.toggle("neg", sim.netProfit < 0);
        }

        const profitBreak = document.getElementById("trdProfitBreak");
        if (profitBreak) {
          profitBreak.innerHTML = [
            `<span>Teto Usado (0x0): <strong style="color:#f8fafc;">R$ ${engine.formatNumber(sim.maxTradeBreakEven, 2)}</strong></span>`,
            `<span>Teto c/ Piso: <strong style="color:#c084fc;">R$ ${engine.formatNumber(sim.maxTradeWithFloor, 2)}</strong></span>`,
          ].join("");
        }

        if (toggleBtn) {
          toggleBtn.textContent = autoDeal.tradeActive
            ? "✕ Desativar Troca da Ficha"
            : "○ Ativar Troca sem Sair";
        }
      };

      const syncTradeInputs = () => {
        autoDeal.tradeAppraisal = inpAppraisal.value;
        autoDeal.tradeAllowance = inpAllowance.value;
        autoDeal.tradePayoff = inpPayoff.value;
        autoDeal.tradeCashDown = inpCash.value;
        autoDeal.bonusInput = inpBonus.value;
        autoDeal.courtesyInput = inpCourtesy.value;
        autoDeal.minProfitFloor = inpFloor.value;
        autoDeal.tradeActive = true;
        saveAutoDeal();
        const tabBtn = modalBody.querySelector('[data-desk-tab="TRADE"]');
        if (tabBtn) tabBtn.textContent = "🚗 Troca ●";
        refreshTradeDom();
      };

      setupInlineNumpad(
        [inpAppraisal, inpAllowance, inpPayoff, inpCash, inpBonus, inpCourtesy, inpFloor],
        document.getElementById("trdInlinePad"),
        syncTradeInputs,
        null,
        {
          docked: true,
          activeLabelEl: document.getElementById("trdActiveFieldLabel"),
        }
      );

      toggleBtn.addEventListener("click", () => {
        haptic();
        autoDeal.tradeActive = !autoDeal.tradeActive;
        saveAutoDeal();
        renderAutoModal();
      });

      document.getElementById("trdConfirmGoMainBtn").addEventListener("click", () => {
        haptic();
        syncTradeInputs();
        autoDeal.tradeActive = true;
        autoDeal.deskTab = "MAIN";
        saveAutoDeal();
        renderAutoModal();
      });

      refreshTradeDom();
      return;
    }

    // =========================================================================
    // SUB-DESK 3: META DE PARCELA (Conta Reversa em 3 Caminhos p/ Fechamento)
    // =========================================================================
    if (deskTab === "TARGET") {
      modalBody.innerHTML = `
        <div class="auto-desk">
          <div class="auto-topbar">
            ${buildDeskNavHtml()}
            <div id="tgtTopMeta" class="auto-submeta"></div>
            <div class="auto-top-actions">
              <button id="autoOpenSavedBtn" type="button" class="auto-btn-secondary">Fichas (${autoSavedDeals.length})</button>
              <button id="autoOpenCfgBtn" type="button" class="auto-btn-secondary">Tabelas</button>
            </div>
          </div>

          <div class="auto-lower-split">
            <div class="auto-left-stack">
              <div class="auto-inputs-grid-4">
                <div class="auto-field">
                  <div class="auto-field-head">
                    <label for="tgtInpPmt">Parcela Alvo Cliente (R$)</label>
                  </div>
                  <input id="tgtInpPmt" class="auto-input" data-numfmt="brl" data-padlabel="Parcela Alvo" type="text" readonly inputmode="none" value="${escapeHtml(autoDeal.targetPmtInput)}" />
                </div>

                <div class="auto-field">
                  <div class="auto-field-head">
                    <label for="tgtInpTerm">Prazo (x)</label>
                  </div>
                  <input id="tgtInpTerm" class="auto-input" data-intonly="1" data-padlabel="Prazo (x)" type="text" readonly inputmode="none" value="${escapeHtml(String(autoDeal.term))}" />
                </div>

                <div class="auto-field">
                  <div class="auto-field-head">
                    <label for="tgtInpRate">Taxa Base (% a.m.)</label>
                  </div>
                  <input id="tgtInpRate" class="auto-input" data-numfmt="pct" data-padlabel="Taxa Base (%)" type="text" readonly inputmode="none" value="${escapeHtml(autoDeal.ratePct)}" />
                </div>

                <div class="auto-field">
                  <div class="auto-field-head">
                    <label for="tgtInpFloor">Piso Lucro Loja (R$)</label>
                  </div>
                  <input id="tgtInpFloor" class="auto-input" data-numfmt="brl" data-padlabel="Piso Lucro Loja" type="text" readonly inputmode="none" value="${escapeHtml(autoDeal.minProfitFloor)}" />
                </div>
              </div>

              <div class="auto-group">
                <div class="auto-chip-row" style="justify-content:space-between; align-items:center;">
                  <div style="display:flex; gap:4px; align-items:center;">
                    <span style="font-size:0.62rem; color:#94a3b8; font-weight:700; margin-right:2px;">PRAZO RÁPIDO:</span>
                    ${[24, 36, 48, 60]
                      .map(
                        (n) =>
                          `<button type="button" class="auto-chip ${parseInt(autoDeal.term, 10) === n ? "active" : ""}" data-tgt-term="${n}">${n}x</button>`
                      )
                      .join("")}
                  </div>
                  <button id="tgtPullCurrentPmtBtn" type="button" class="auto-chip" title="Puxar parcela atual menos R$ 100">Usar Atual − R$ 100</button>
                </div>
              </div>

              <div id="tgtCardsGrid" class="auto-target-grid"></div>
            </div>

            <div class="auto-pad-dock">
              <div class="auto-pad-head">
                <span>Campo:</span>
                <strong id="tgtActiveFieldLabel"></strong>
              </div>
              <div id="tgtInlinePad" class="inline-numpad docked-pad"></div>
            </div>
          </div>
        </div>
      `;

      bindCommonTopBarEvents();

      const inpTarget = document.getElementById("tgtInpPmt");
      const inpTerm = document.getElementById("tgtInpTerm");
      const inpRate = document.getElementById("tgtInpRate");
      const inpFloor = document.getElementById("tgtInpFloor");
      const cardsGrid = document.getElementById("tgtCardsGrid");

      const refreshTargetDom = () => {
        const snap = computeAutoDealSnapshot();
        const solved = solveAutoTargetPmtPaths(snap);

        const topMeta = document.getElementById("tgtTopMeta");
        if (topMeta) {
          topMeta.innerHTML = `<span>Hoje: <strong>${snap.term}x R$ ${engine.formatNumber(snap.pmt, 2)}</strong></span><span>Lucro Hoje: <strong>R$ ${engine.formatNumber(snap.netProfit, 2)}</strong></span>`;
        }

        // Card 1: By Discount
        let c1Body = "";
        if (!solved.pathDisc.feasible) {
          c1Body = `<div class="auto-tcard-na">Inviável apenas no desconto para este prazo/entrada.</div>`;
        } else {
          const d = solved.pathDisc;
          const cls = d.netProfit < 0 ? "neg" : d.meetsFloor ? "pos" : "warn";
          const extraTxt =
            d.extraDiscount > 0
              ? `+R$ ${engine.formatNumber(d.extraDiscount, 2)} desc. extra`
              : `Já cabe s/ desc. extra`;
          c1Body = `
            <div class="auto-tcard-main">Desc. R$ ${engine.formatNumber(d.reqDiscount, 2)}</div>
            <div class="auto-tcard-sub">${extraTxt} • Venda R$ ${engine.formatNumber(d.newSalePrice, 2)}</div>
            <div class="auto-tcard-profit ${cls}">Lucro Loja: R$ ${engine.formatNumber(d.netProfit, 2)}</div>
            <button type="button" class="auto-tcard-btn" data-apply-path="DISC" data-val="${d.reqDiscount.toFixed(2)}">Aplicar no Preço</button>
          `;
        }

        // Card 2: By Down Payment
        let c2Body = "";
        if (!solved.pathDown.feasible) {
          c2Body = `<div class="auto-tcard-na">Inviável pela entrada.</div>`;
        } else {
          const dw = solved.pathDown;
          const cls = dw.netProfit < 0 ? "neg" : dw.meetsFloor ? "pos" : "warn";
          const diffTxt =
            dw.extraDown > 0
              ? `Pedir +R$ ${engine.formatNumber(dw.extraDown, 2)}`
              : `Pode reduzir R$ ${engine.formatNumber(Math.abs(dw.extraDown), 2)}`;
          c2Body = `
            <div class="auto-tcard-main">${diffTxt}</div>
            <div class="auto-tcard-sub">Entrada Total: R$ ${engine.formatNumber(dw.reqDown, 2)}</div>
            <div class="auto-tcard-profit ${cls}">Lucro Loja: R$ ${engine.formatNumber(dw.netProfit, 2)}</div>
            <button type="button" class="auto-tcard-btn" data-apply-path="DOWN" data-val="${dw.reqDown.toFixed(2)}">Aplicar Entrada</button>
          `;
        }

        // Card 3: By Rate / Bank Table
        let c3Body = "";
        if (!solved.pathRate.feasible) {
          c3Body = `
            <div class="auto-tcard-main" style="color:#fbbf24;">Mín. R$ ${engine.formatNumber(solved.pathRate.minPossiblePmt, 2)}</div>
            <div class="auto-tcard-sub">Mesmo c/ <strong>Taxa 0,00%</strong> em ${snap.term}x não chega em R$ ${engine.formatNumber(solved.targetPmt, 2)}.</div>
            <div class="auto-tcard-profit">Combine +Entrada ou Desconto</div>
          `;
        } else {
          const rt = solved.pathRate;
          const cls = rt.netProfitNoRet < 0 ? "neg" : rt.netProfitNoRet >= solved.floor ? "pos" : "warn";
          c3Body = `
            <div class="auto-tcard-main">Taxa ${engine.formatNumber(rt.reqRate, 2)}% a.m.</div>
            <div class="auto-tcard-sub">c/ Retorno: R$ ${engine.formatNumber(rt.netProfitWithRet, 2)}</div>
            <div class="auto-tcard-profit ${cls}">s/ Retorno (R0): R$ ${engine.formatNumber(rt.netProfitNoRet, 2)}</div>
            <button type="button" class="auto-tcard-btn" data-apply-path="RATE" data-val="${rt.reqRate.toFixed(2)}">Aplicar Taxa</button>
          `;
        }

        cardsGrid.innerHTML = `
          <div class="auto-tcard">
            <div class="auto-tcard-title">1. PELO DESCONTO</div>
            ${c1Body}
          </div>
          <div class="auto-tcard">
            <div class="auto-tcard-title">2. PELA ENTRADA</div>
            ${c2Body}
          </div>
          <div class="auto-tcard">
            <div class="auto-tcard-title">3. PELA TAXA / BANCO</div>
            ${c3Body}
          </div>
        `;

        cardsGrid.querySelectorAll("[data-apply-path]").forEach((btn) => {
          btn.addEventListener("click", () => {
            haptic();
            const kind = btn.dataset.applyPath;
            const numVal = parseFloat(btn.dataset.val) || 0;
            if (kind === "DISC") {
              if (autoDeal.segment === "0KM") {
                autoDeal.discountUnit = "BRL";
                autoDeal.discount = engine.formatNumber(numVal, 2);
              } else if (autoDeal.segment === "VD") {
                autoDeal.vdDiscUnit = "BRL";
                autoDeal.vdDiscount = engine.formatNumber(numVal, 2);
              } else {
                autoDeal.usedDiscUnit = "BRL";
                autoDeal.usedDiscount = engine.formatNumber(numVal, 2);
              }
            } else if (kind === "DOWN") {
              if (autoDeal.tradeActive) {
                const netUsed =
                  (parseNum(String(autoDeal.tradeAllowance)) || 0) -
                  (parseNum(String(autoDeal.tradePayoff)) || 0);
                autoDeal.tradeCashDown = engine.formatNumber(Math.max(0, numVal - netUsed), 2);
              } else if (autoDeal.segment === "0KM") {
                autoDeal.down0km = engine.formatNumber(numVal, 2);
              } else if (autoDeal.segment === "VD") {
                autoDeal.downVd = engine.formatNumber(numVal, 2);
              } else {
                autoDeal.downUsed = engine.formatNumber(numVal, 2);
              }
            } else if (kind === "RATE") {
              autoDeal.ratePct = engine.formatNumber(numVal, 2);
              autoDeal.bankIdx = -1;
            }
            autoDeal.deskTab = "MAIN";
            saveAutoDeal();
            renderAutoModal();
          });
        });
      };

      const syncTargetInputs = () => {
        autoDeal.targetPmtInput = inpTarget.value;
        autoDeal.term = inpTerm.value;
        autoDeal.ratePct = inpRate.value;
        autoDeal.minProfitFloor = inpFloor.value;
        saveAutoDeal();
        modalBody.querySelectorAll("[data-tgt-term]").forEach((b) =>
          b.classList.toggle("active", parseInt(b.dataset.tgtTerm, 10) === parseInt(autoDeal.term, 10))
        );
        refreshTargetDom();
      };

      setupInlineNumpad(
        [inpTarget, inpTerm, inpRate, inpFloor],
        document.getElementById("tgtInlinePad"),
        syncTargetInputs,
        null,
        {
          docked: true,
          activeLabelEl: document.getElementById("tgtActiveFieldLabel"),
        }
      );

      modalBody.querySelectorAll("[data-tgt-term]").forEach((btn) => {
        btn.addEventListener("click", () => {
          haptic();
          inpTerm.value = btn.dataset.tgtTerm;
          syncTargetInputs();
        });
      });

      document.getElementById("tgtPullCurrentPmtBtn").addEventListener("click", () => {
        haptic();
        const snap = computeAutoDealSnapshot();
        const suggested = Math.max(100, Math.floor((snap.pmt - 100) / 10) * 10);
        inpTarget.value = engine.formatNumber(suggested, 2);
        syncTargetInputs();
      });

      refreshTargetDom();
      return;
    }

    // =========================================================================
    // SUB-DESK 4: DUELO TAXA 0% MONTADORA vs. BANCO C/ BÔNUS & RETORNO
    // =========================================================================
    if (deskTab === "DUEL") {
      modalBody.innerHTML = `
        <div class="auto-desk">
          <div class="auto-topbar">
            ${buildDeskNavHtml()}
            <div id="duelTopMeta" class="auto-submeta"></div>
            <div class="auto-top-actions">
              <button id="autoOpenSavedBtn" type="button" class="auto-btn-secondary">Fichas (${autoSavedDeals.length})</button>
              <button id="autoOpenCfgBtn" type="button" class="auto-btn-secondary">Tabelas</button>
            </div>
          </div>

          <div class="auto-lower-split">
            <div class="auto-left-stack">
              <div class="auto-inputs-grid-5">
                <div class="auto-field">
                  <div class="auto-field-head">
                    <label for="duelInpRateA">Taxa Campanha (%)</label>
                  </div>
                  <input id="duelInpRateA" class="auto-input" data-numfmt="pct" data-padlabel="Taxa Montadora" type="text" readonly inputmode="none" value="${escapeHtml(autoDeal.duelRateA)}" />
                </div>

                <div class="auto-field">
                  <div class="auto-field-head">
                    <label for="duelInpTermA">Prazo Camp. (x)</label>
                  </div>
                  <input id="duelInpTermA" class="auto-input" data-intonly="1" data-padlabel="Prazo Montadora" type="text" readonly inputmode="none" value="${escapeHtml(String(autoDeal.duelTermA))}" />
                </div>

                <div class="auto-field">
                  <div class="auto-field-head">
                    <label for="duelInpDiscA">Desc. Cliente A (R$)</label>
                  </div>
                  <input id="duelInpDiscA" class="auto-input" data-numfmt="brl" data-padlabel="Desconto em A" type="text" readonly inputmode="none" value="${escapeHtml(autoDeal.duelDiscA)}" />
                </div>

                <div class="auto-field">
                  <div class="auto-field-head">
                    <label for="duelInpSubA">Subsídio Loja (R$)</label>
                  </div>
                  <input id="duelInpSubA" class="auto-input" data-numfmt="brl" data-padlabel="Subsídio Taxa Loja" type="text" readonly inputmode="none" value="${escapeHtml(autoDeal.duelSubsidyA)}" />
                </div>

                <div class="auto-field">
                  <div class="auto-field-head">
                    <label for="duelInpBonusA">Bônus em A (R$)</label>
                  </div>
                  <input id="duelInpBonusA" class="auto-input" data-numfmt="brl" data-padlabel="Bônus Campanha A" type="text" readonly inputmode="none" value="${escapeHtml(autoDeal.duelBonusA)}" />
                </div>
              </div>

              <div class="auto-group">
                <div class="auto-chip-row" style="justify-content:space-between; align-items:center;">
                  <div style="display:flex; gap:4px; align-items:center;">
                    <span style="font-size:0.62rem; color:#94a3b8; font-weight:700; margin-right:2px;">CAMPANHA RÁPIDA:</span>
                    <button type="button" class="auto-chip" data-duel-preset="0,00|18">0% em 18x</button>
                    <button type="button" class="auto-chip" data-duel-preset="0,00|24">0% em 24x</button>
                    <button type="button" class="auto-chip" data-duel-preset="0,00|36">0% em 36x</button>
                    <button type="button" class="auto-chip" data-duel-preset="0,99|36">0,99% em 36x</button>
                    <button type="button" class="auto-chip" data-duel-preset="0,99|48">0,99% em 48x</button>
                  </div>
                </div>
              </div>

              <div class="auto-summary-grid">
                <div id="duelCardA" class="auto-card-client"></div>
                <div id="duelCardB" class="auto-card-manager"></div>
              </div>

              <div class="auto-actions-bar">
                <div class="auto-actions-left">
                  <button id="duelUseABtn" type="button" class="auto-btn-secondary">Levar Opção A p/ Mesa</button>
                </div>
                <button id="duelShareBothBtn" type="button" class="auto-btn-primary">Enviar As 2 Opções p/ Cliente</button>
              </div>
            </div>

            <div class="auto-pad-dock">
              <div class="auto-pad-head">
                <span>Campo:</span>
                <strong id="duelActiveFieldLabel"></strong>
              </div>
              <div id="duelInlinePad" class="inline-numpad docked-pad"></div>
            </div>
          </div>
        </div>
      `;

      bindCommonTopBarEvents();

      const inpRateA = document.getElementById("duelInpRateA");
      const inpTermA = document.getElementById("duelInpTermA");
      const inpDiscA = document.getElementById("duelInpDiscA");
      const inpSubA = document.getElementById("duelInpSubA");
      const inpBonusA = document.getElementById("duelInpBonusA");

      const refreshDuelDom = () => {
        const snap = computeAutoDealSnapshot();
        const cmp = computeAutoDuelComparison(snap);
        const aWins = cmp.optA.profit > cmp.optB.profit;
        const diffAbs = Math.abs(cmp.storeDiffBMinusA);

        const topMeta = document.getElementById("duelTopMeta");
        if (topMeta) {
          topMeta.innerHTML = `<span>Entrada Comum: <strong>R$ ${engine.formatNumber(snap.downPayment, 2)}</strong></span>`;
        }

        document.getElementById("duelCardA").innerHTML = `
          <div class="auto-card-label">
            <span>OPÇÃO A • TAXA MONTADORA (${engine.formatNumber(cmp.optA.rate, 2)}%)</span>
            ${aWins && diffAbs > 1 ? `<span class="auto-win-pill">★ +R$ ${engine.formatNumber(diffAbs, 0)} LOJA</span>` : ""}
          </div>
          <div class="auto-main-val">${cmp.optA.fin > 0 ? `${cmp.optA.term}x de R$ ${engine.formatNumber(cmp.optA.pmt, 2)}` : "À Vista"}</div>
          <div class="auto-breakdown">
            <span>Venda: <strong>R$ ${engine.formatNumber(cmp.optA.sale, 2)}</strong></span>
            <span>Subsídio: <strong>-R$ ${engine.formatNumber(cmp.optA.subsidy, 2)}</strong></span>
            <span>Lucro Loja: <strong style="color:${cmp.optA.profit >= 0 ? "#4ade80" : "#f87171"};">R$ ${engine.formatNumber(cmp.optA.profit, 2)}</strong></span>
          </div>
        `;

        document.getElementById("duelCardB").innerHTML = `
          <div class="auto-card-label">
            <span>OPÇÃO B • ${escapeHtml(cmp.optB.bankName.toUpperCase())} (${engine.formatNumber(cmp.optB.rate, 2)}%)</span>
            ${!aWins && diffAbs > 1 ? `<span class="auto-win-pill">★ +R$ ${engine.formatNumber(diffAbs, 0)} LOJA</span>` : ""}
          </div>
          <div class="auto-main-val">${cmp.optB.fin > 0 ? `${cmp.optB.term}x de R$ ${engine.formatNumber(cmp.optB.pmt, 2)}` : "À Vista"}</div>
          <div class="auto-breakdown">
            <span>Venda: <strong>R$ ${engine.formatNumber(cmp.optB.sale, 2)}</strong></span>
            <span>Ret.+Bônus: <strong>+R$ ${engine.formatNumber(cmp.optB.bonus + cmp.optB.ret, 2)}</strong></span>
            <span>Lucro Loja: <strong style="color:${cmp.optB.profit >= 0 ? "#4ade80" : "#f87171"};">R$ ${engine.formatNumber(cmp.optB.profit, 2)}</strong></span>
          </div>
        `;
      };

      const syncDuelInputs = () => {
        autoDeal.duelRateA = inpRateA.value;
        autoDeal.duelTermA = inpTermA.value;
        autoDeal.duelDiscA = inpDiscA.value;
        autoDeal.duelSubsidyA = inpSubA.value;
        autoDeal.duelBonusA = inpBonusA.value;
        saveAutoDeal();
        refreshDuelDom();
      };

      setupInlineNumpad(
        [inpRateA, inpTermA, inpDiscA, inpSubA, inpBonusA],
        document.getElementById("duelInlinePad"),
        syncDuelInputs,
        null,
        {
          docked: true,
          activeLabelEl: document.getElementById("duelActiveFieldLabel"),
        }
      );

      modalBody.querySelectorAll("[data-duel-preset]").forEach((btn) => {
        btn.addEventListener("click", () => {
          haptic();
          const [rStr, tStr] = btn.dataset.duelPreset.split("|");
          inpRateA.value = rStr;
          inpTermA.value = tStr;
          syncDuelInputs();
        });
      });

      document.getElementById("duelUseABtn").addEventListener("click", () => {
        haptic();
        const discVal = Math.max(0, parseNum(inpDiscA.value) || 0);
        if (autoDeal.segment === "0KM") {
          autoDeal.discountUnit = "BRL";
          autoDeal.discount = engine.formatNumber(discVal, 2);
        } else if (autoDeal.segment === "VD") {
          autoDeal.vdDiscUnit = "BRL";
          autoDeal.vdDiscount = engine.formatNumber(discVal, 2);
        } else {
          autoDeal.usedDiscUnit = "BRL";
          autoDeal.usedDiscount = engine.formatNumber(discVal, 2);
        }
        autoDeal.ratePct = inpRateA.value;
        autoDeal.term = inpTermA.value;
        autoDeal.returnUnit = "BRL";
        autoDeal.returnInput = "0,00";
        autoDeal.bonusUnit = "BRL";
        autoDeal.bonusInput = inpBonusA.value;
        autoDeal.bankIdx = 0;
        autoDeal.deskTab = "MAIN";
        saveAutoDeal();
        renderAutoModal();
      });

      document.getElementById("duelShareBothBtn").addEventListener("click", () => {
        haptic();
        const snap = computeAutoDealSnapshot();
        const cmp = computeAutoDuelComparison(snap);
        const lines = [
          `*Comparativo de Condições — Veículo 0km*`,
          `• Entrada / Troca: R$ ${engine.formatNumber(snap.downPayment, 2)}`,
          ``,
          `*Opção 1 — Campanha Taxa ${engine.formatNumber(cmp.optA.rate, 2)}% a.m.*`,
          `• Valor do Veículo: R$ ${engine.formatNumber(cmp.optA.sale, 2)}`,
          `• Financiamento: *${cmp.optA.term}x de R$ ${engine.formatNumber(cmp.optA.pmt, 2)}*`,
          ``,
          `*Opção 2 — Condição Especial c/ Desconto*`,
          `• Valor com Desconto: R$ ${engine.formatNumber(cmp.optB.sale, 2)}`,
          `• Financiamento: *${cmp.optB.term}x de R$ ${engine.formatNumber(cmp.optB.pmt, 2)}*`,
          ``,
          `_Simulação sujeita à aprovação de crédito._`,
        ];
        shareViaWhatsApp(lines.join("\n"));
      });

      refreshDuelDom();
      return;
    }

    // =========================================================================
    // SUB-DESK 1: MESA PRINCIPAL (0km Varejo, Venda Direta e Seminovo)
    // =========================================================================
    const initSnap = computeAutoDealSnapshot();
    const downFieldLabel = autoDeal.tradeActive
      ? `<label for="autoInpDown">Entrada + Troca</label><button type="button" class="auto-trade-pill" id="autoJumpTradeBtn">🚗 Troca ●</button>`
      : `<label for="autoInpDown">Entrada + Troca (R$)</label><button type="button" class="auto-trade-link" id="autoJumpTradeBtn">+ Usado</button>`;
    const downFieldDisplayVal = autoDeal.tradeActive
      ? engine.formatNumber(initSnap.downPayment, 2)
      : seg === "0KM"
      ? autoDeal.down0km
      : seg === "VD"
      ? autoDeal.downVd
      : autoDeal.downUsed;

    let row1Html = "";
    let bonusFieldHtml = "";

    if (seg === "0KM") {
      row1Html = `
        <div class="auto-inputs-grid-4">
          <div class="auto-field">
            <div class="auto-field-head">
              <label for="autoInpPrice">Preço Tabela (R$)</label>
            </div>
            <input id="autoInpPrice" class="auto-input" data-numfmt="brl" data-padlabel="Preço Tabela" type="text" readonly inputmode="none" value="${escapeHtml(autoDeal.tablePrice)}" />
          </div>

          <div class="auto-field">
            <div class="auto-field-head">
              <label for="autoInpCost">Custo do Carro (R$)</label>
            </div>
            <input id="autoInpCost" class="auto-input" data-numfmt="brl" data-padlabel="Custo do Carro" type="text" readonly inputmode="none" value="${escapeHtml(autoDeal.cost0km)}" />
          </div>

          <div class="auto-field">
            <div class="auto-field-head">
              <label for="autoInpDisc">Desconto Dado</label>
              <div class="auto-unit-switch">
                <button type="button" class="auto-unit-btn ${autoDeal.discountUnit === "BRL" ? "active" : ""}" data-disc0-unit="BRL">R$</button>
                <button type="button" class="auto-unit-btn ${autoDeal.discountUnit === "PCT" ? "active" : ""}" data-disc0-unit="PCT">%</button>
              </div>
            </div>
            <input id="autoInpDisc" class="auto-input" data-numfmt="${autoDeal.discountUnit === "PCT" ? "pct" : "brl"}" data-padlabel="Desconto Dado" type="text" readonly inputmode="none" value="${escapeHtml(autoDeal.discount)}" />
          </div>

          <div class="auto-field">
            <div class="auto-field-head">
              ${downFieldLabel}
            </div>
            <input id="autoInpDown" class="auto-input" data-numfmt="brl" data-padlabel="Entrada + Troca" type="text" readonly inputmode="none" value="${escapeHtml(downFieldDisplayVal)}" />
          </div>
        </div>
      `;

      bonusFieldHtml = `
        <div class="auto-field">
          <div class="auto-field-head">
            <label for="autoInpBonus">Bônus Fábrica</label>
            <div class="auto-unit-switch">
              <button type="button" class="auto-unit-btn ${autoDeal.bonusUnit === "BRL" ? "active" : ""}" data-bonus-unit="BRL">R$</button>
              <button type="button" class="auto-unit-btn ${autoDeal.bonusUnit === "PCT" ? "active" : ""}" data-bonus-unit="PCT">%</button>
            </div>
          </div>
          <input id="autoInpBonus" class="auto-input" data-numfmt="${autoDeal.bonusUnit === "PCT" ? "pct" : "brl"}" data-padlabel="Bônus Fábrica" type="text" readonly inputmode="none" value="${escapeHtml(autoDeal.bonusInput)}" />
        </div>
      `;
    } else if (seg === "VD") {
      row1Html = `
        <div class="auto-inputs-grid-4">
          <div class="auto-field">
            <div class="auto-field-head">
              <label for="autoInpPrice">Preço Público Tabela (R$)</label>
            </div>
            <input id="autoInpPrice" class="auto-input" data-numfmt="brl" data-padlabel="Preço Tabela" type="text" readonly inputmode="none" value="${escapeHtml(autoDeal.vdTablePrice)}" />
          </div>

          <div class="auto-field">
            <div class="auto-field-head">
              <label for="autoInpDisc">Desconto Fábrica VD</label>
              <div class="auto-unit-switch">
                <button type="button" class="auto-unit-btn ${autoDeal.vdDiscUnit === "PCT" ? "active" : ""}" data-vddisc-unit="PCT">%</button>
                <button type="button" class="auto-unit-btn ${autoDeal.vdDiscUnit === "BRL" ? "active" : ""}" data-vddisc-unit="BRL">R$</button>
              </div>
            </div>
            <input id="autoInpDisc" class="auto-input" data-numfmt="${autoDeal.vdDiscUnit === "PCT" ? "pct" : "brl"}" data-padlabel="Desconto VD" type="text" readonly inputmode="none" value="${escapeHtml(autoDeal.vdDiscount)}" />
          </div>

          <div class="auto-field">
            <div class="auto-field-head">
              <label for="autoInpVdComm">Comissão VD</label>
              <div class="auto-unit-switch">
                <button type="button" class="auto-unit-btn ${autoDeal.vdCommUnit === "PCT" ? "active" : ""}" data-vdcomm-unit="PCT">%</button>
                <button type="button" class="auto-unit-btn ${autoDeal.vdCommUnit === "BRL" ? "active" : ""}" data-vdcomm-unit="BRL">R$</button>
              </div>
            </div>
            <input id="autoInpVdComm" class="auto-input" data-numfmt="${autoDeal.vdCommUnit === "PCT" ? "pct" : "brl"}" data-padlabel="Comissão VD" type="text" readonly inputmode="none" value="${escapeHtml(autoDeal.vdCommInput)}" />
          </div>

          <div class="auto-field">
            <div class="auto-field-head">
              ${downFieldLabel}
            </div>
            <input id="autoInpDown" class="auto-input" data-numfmt="brl" data-padlabel="Entrada + Troca" type="text" readonly inputmode="none" value="${escapeHtml(downFieldDisplayVal)}" />
          </div>
        </div>
      `;

      bonusFieldHtml = `
        <div class="auto-field">
          <div class="auto-field-head">
            <label for="autoInpBonus">Bônus Fábrica</label>
            <div class="auto-unit-switch">
              <button type="button" class="auto-unit-btn ${autoDeal.bonusUnit === "BRL" ? "active" : ""}" data-bonus-unit="BRL">R$</button>
              <button type="button" class="auto-unit-btn ${autoDeal.bonusUnit === "PCT" ? "active" : ""}" data-bonus-unit="PCT">%</button>
            </div>
          </div>
          <input id="autoInpBonus" class="auto-input" data-numfmt="${autoDeal.bonusUnit === "PCT" ? "pct" : "brl"}" data-padlabel="Bônus Fábrica" type="text" readonly inputmode="none" value="${escapeHtml(autoDeal.bonusInput)}" />
        </div>
      `;
    } else {
      row1Html = `
        <div class="auto-inputs-grid-4">
          <div class="auto-field">
            <div class="auto-field-head">
              <label for="autoInpPrice">Preço Venda / Anúncio (R$)</label>
            </div>
            <input id="autoInpPrice" class="auto-input" data-numfmt="brl" data-padlabel="Preço Venda" type="text" readonly inputmode="none" value="${escapeHtml(autoDeal.usedSale)}" />
          </div>

          <div class="auto-field">
            <div class="auto-field-head">
              <label for="autoInpCost">Custo do Carro (R$)</label>
            </div>
            <input id="autoInpCost" class="auto-input" data-numfmt="brl" data-padlabel="Custo do Carro" type="text" readonly inputmode="none" value="${escapeHtml(autoDeal.usedCost)}" />
          </div>

          <div class="auto-field">
            <div class="auto-field-head">
              <label for="autoInpDisc">Desconto Dado</label>
              <div class="auto-unit-switch">
                <button type="button" class="auto-unit-btn ${autoDeal.usedDiscUnit === "BRL" ? "active" : ""}" data-useddisc-unit="BRL">R$</button>
                <button type="button" class="auto-unit-btn ${autoDeal.usedDiscUnit === "PCT" ? "active" : ""}" data-useddisc-unit="PCT">%</button>
              </div>
            </div>
            <input id="autoInpDisc" class="auto-input" data-numfmt="${autoDeal.usedDiscUnit === "PCT" ? "pct" : "brl"}" data-padlabel="Desconto Dado" type="text" readonly inputmode="none" value="${escapeHtml(autoDeal.usedDiscount)}" />
          </div>

          <div class="auto-field">
            <div class="auto-field-head">
              ${downFieldLabel}
            </div>
            <input id="autoInpDown" class="auto-input" data-numfmt="brl" data-padlabel="Entrada + Troca" type="text" readonly inputmode="none" value="${escapeHtml(downFieldDisplayVal)}" />
          </div>
        </div>
      `;

      bonusFieldHtml = `
        <div class="auto-field">
          <div class="auto-field-head">
            <label for="autoInpBonus">Bônus Troca (R$)</label>
          </div>
          <input id="autoInpBonus" class="auto-input" data-numfmt="brl" data-padlabel="Bônus Troca" type="text" readonly inputmode="none" value="${escapeHtml(autoDeal.bonusInput)}" />
        </div>
      `;
    }

    const banksHtml = autoConfig.banks
      .map(
        (b, idx) =>
          `<button type="button" class="auto-chip ${Number(autoDeal.bankIdx) === idx ? "active" : ""}" data-auto-bank="${idx}">${escapeHtml(b.name)} ${engine.formatNumber(b.baseRate, 2)}%</button>`
      )
      .join("");

    modalBody.innerHTML = `
      <div class="auto-desk">
        <div class="auto-topbar">
          ${buildDeskNavHtml()}
          <div class="auto-seg-switch">
            <button type="button" class="auto-seg-btn ${seg === "0KM" ? "active" : ""}" data-auto-seg="0KM">0km</button>
            <button type="button" class="auto-seg-btn ${seg === "VD" ? "active" : ""}" data-auto-seg="VD">VD</button>
            <button type="button" class="auto-seg-btn ${seg === "SEMINOVO" ? "active" : ""}" data-auto-seg="SEMINOVO">Seminovo</button>
          </div>
          <div class="auto-top-actions">
            <button id="autoOpenSavedBtn" type="button" class="auto-btn-secondary">Fichas (${autoSavedDeals.length})</button>
            <button id="autoOpenCfgBtn" type="button" class="auto-btn-secondary">Tabelas</button>
          </div>
        </div>

        <div class="auto-lower-split">
          <div class="auto-left-stack">
            ${row1Html}

            <div class="auto-inputs-grid-5">
              <div class="auto-field">
                <div class="auto-field-head">
                  <label for="autoInpTerm">Prazo (x)</label>
                </div>
                <input id="autoInpTerm" class="auto-input" data-padlabel="Prazo (x)" type="text" readonly inputmode="none" data-intonly="1" value="${escapeHtml(String(autoDeal.term))}" />
              </div>

              <div class="auto-field">
                <div class="auto-field-head">
                  <label for="autoInpRate">Taxa (% a.m.)</label>
                </div>
                <input id="autoInpRate" class="auto-input" data-numfmt="pct" data-padlabel="Taxa (% a.m.)" type="text" readonly inputmode="none" value="${escapeHtml(autoDeal.ratePct)}" />
              </div>

              <div class="auto-field">
                <div class="auto-field-head">
                  <label for="autoInpReturn">Retorno Banco</label>
                  <div class="auto-unit-switch">
                    <button type="button" class="auto-unit-btn ${autoDeal.returnUnit === "BRL" ? "active" : ""}" data-ret-unit="BRL">R$</button>
                    <button type="button" class="auto-unit-btn ${autoDeal.returnUnit === "PCT" ? "active" : ""}" data-ret-unit="PCT">%</button>
                  </div>
                </div>
                <input id="autoInpReturn" class="auto-input" data-numfmt="${autoDeal.returnUnit === "PCT" ? "pct" : "brl"}" data-padlabel="Retorno Banco" type="text" readonly inputmode="none" value="${escapeHtml(autoDeal.returnInput)}" />
              </div>

              ${bonusFieldHtml}

              <div class="auto-field">
                <div class="auto-field-head">
                  <label for="autoInpCourtesy">Cortesias (R$)</label>
                </div>
                <input id="autoInpCourtesy" class="auto-input" data-numfmt="brl" data-padlabel="Cortesias (R$)" type="text" readonly inputmode="none" value="${escapeHtml(autoDeal.courtesyInput)}" />
              </div>
            </div>

            <div class="auto-group">
              <div class="auto-group-head">
                <span>Atalho de Bancos e Opções do Contrato</span>
                <span id="autoRateMeta" class="auto-group-meta"></span>
              </div>
              <div class="auto-chip-row" style="justify-content:space-between;">
                <div style="display:flex; flex-wrap:wrap; gap:4px;">
                  ${banksHtml}
                </div>
                <div style="display:flex; flex-wrap:wrap; gap:4px;">
                  <button id="autoBalloonBtn" type="button" class="auto-chip ${autoDeal.balloonOn ? "toggle-on" : ""}">Balão ${autoDeal.balloonPct}%</button>
                  <button id="autoFeesBtn" type="button" class="auto-chip ${autoDeal.includeFees ? "toggle-on" : ""}">+ IOF / TAC</button>
                </div>
              </div>
            </div>

            <div class="auto-summary-grid">
              <div class="auto-card-client">
                <div class="auto-card-label">
                  <span>Condição Cliente</span>
                  <span id="autoClientSubLabel"></span>
                </div>
                <div id="autoClientMain" class="auto-main-val"></div>
                <div id="autoClientBreak" class="auto-breakdown"></div>
              </div>

              <div class="auto-card-manager">
                <div class="auto-card-label">
                  <span>Resultado Líquido (Gerente)</span>
                  <span id="autoMgrPctLabel"></span>
                </div>
                <div id="autoMgrMain" class="auto-main-val"></div>
                <div id="autoMgrBreak" class="auto-breakdown"></div>
              </div>
            </div>

            <div class="auto-actions-bar">
              <div class="auto-actions-left">
                <button id="autoSaveDealBtn" type="button" class="auto-btn-secondary">Salvar Ficha</button>
                <button id="autoToLcdBtn" type="button" class="auto-btn-secondary">Parcela no Visor</button>
              </div>
              <button id="autoShareClientBtn" type="button" class="auto-btn-primary">Enviar Proposta ao Cliente</button>
            </div>
          </div>

          <div class="auto-pad-dock">
            <div class="auto-pad-head">
              <span>Campo:</span>
              <strong id="autoActiveFieldLabel"></strong>
            </div>
            <div id="autoInlinePad" class="inline-numpad docked-pad"></div>
          </div>
        </div>
      </div>
    `;

    bindCommonTopBarEvents();

    const jumpTradeBtn = document.getElementById("autoJumpTradeBtn");
    if (jumpTradeBtn) {
      jumpTradeBtn.addEventListener("click", (ev) => {
        ev.stopPropagation();
        haptic();
        autoDeal.deskTab = "TRADE";
        saveAutoDeal();
        renderAutoModal();
      });
    }

    const inpPrice = document.getElementById("autoInpPrice");
    const inpCost = document.getElementById("autoInpCost");
    const inpDisc = document.getElementById("autoInpDisc");
    const inpDown = document.getElementById("autoInpDown");
    const inpVdComm = document.getElementById("autoInpVdComm");
    const inpBonus = document.getElementById("autoInpBonus");
    const inpTerm = document.getElementById("autoInpTerm");
    const inpRate = document.getElementById("autoInpRate");
    const inpReturn = document.getElementById("autoInpReturn");
    const inpCourtesy = document.getElementById("autoInpCourtesy");

    const syncInputsToDeal = () => {
      const syncDownField = (rawStr) => {
        if (autoDeal.tradeActive) {
          const desiredTotal = Math.max(0, parseNum(rawStr) || 0);
          const netUsed =
            (parseNum(String(autoDeal.tradeAllowance)) || 0) -
            (parseNum(String(autoDeal.tradePayoff)) || 0);
          autoDeal.tradeCashDown = engine.formatNumber(Math.max(0, desiredTotal - netUsed), 2);
        } else if (autoDeal.segment === "0KM") {
          autoDeal.down0km = rawStr;
        } else if (autoDeal.segment === "VD") {
          autoDeal.downVd = rawStr;
        } else {
          autoDeal.downUsed = rawStr;
        }
      };

      if (autoDeal.segment === "0KM") {
        autoDeal.tablePrice = inpPrice.value;
        if (inpCost) autoDeal.cost0km = inpCost.value;
        autoDeal.discount = inpDisc.value;
        syncDownField(inpDown.value);
      } else if (autoDeal.segment === "VD") {
        autoDeal.vdTablePrice = inpPrice.value;
        autoDeal.vdDiscount = inpDisc.value;
        syncDownField(inpDown.value);
        if (inpVdComm) autoDeal.vdCommInput = inpVdComm.value;
      } else {
        autoDeal.usedSale = inpPrice.value;
        if (inpCost) autoDeal.usedCost = inpCost.value;
        autoDeal.usedDiscount = inpDisc.value;
        syncDownField(inpDown.value);
      }

      if (inpTerm) {
        autoDeal.term = inpTerm.value;
      }

      const prevRate = autoDeal.ratePct;
      autoDeal.ratePct = inpRate.value;
      if (autoDeal.ratePct !== prevRate && autoDeal.bankIdx >= 0) {
        const currentBank = autoConfig.banks[autoDeal.bankIdx];
        if (!currentBank || Math.abs((parseNum(inpRate.value) || 0) - currentBank.baseRate) > 0.001) {
          autoDeal.bankIdx = -1;
          modalBody.querySelectorAll("[data-auto-bank]").forEach((b) => b.classList.remove("active"));
        }
      }

      autoDeal.bonusInput = inpBonus.value;
      autoDeal.returnInput = inpReturn.value;
      autoDeal.courtesyInput = inpCourtesy.value;
      saveAutoDeal();
      refreshAutoLiveDom();
    };

    const refreshAutoLiveDom = () => {
      const snap = computeAutoDealSnapshot();

      const subMeta = document.getElementById("autoSubMetaLine");
      if (subMeta) {
        if (snap.seg === "0KM") {
          const grossPct = snap.salePrice > 0 ? (snap.frontMargin / snap.salePrice) * 100 : 0;
          subMeta.innerHTML = `<span>Venda Final: <strong>R$ ${engine.formatNumber(snap.salePrice, 2)}</strong></span><span>Margem Carro: <strong>R$ ${engine.formatNumber(snap.frontMargin, 2)} (${engine.formatNumber(grossPct, 2)}%)</strong></span>`;
        } else if (snap.seg === "VD") {
          subMeta.innerHTML = `<span>Faturado Fábrica: <strong>R$ ${engine.formatNumber(snap.salePrice, 2)}</strong></span><span>Ganho VD: <strong>R$ ${engine.formatNumber(snap.frontMargin, 2)}</strong></span>`;
        } else {
          const grossPct = snap.salePrice > 0 ? (snap.frontMargin / snap.salePrice) * 100 : 0;
          subMeta.innerHTML = `<span>Venda Final: <strong>R$ ${engine.formatNumber(snap.salePrice, 2)}</strong></span><span>Margem Carro: <strong>R$ ${engine.formatNumber(snap.frontMargin, 2)} (${engine.formatNumber(grossPct, 2)}%)</strong></span>`;
        }
      }

      const rateMeta = document.getElementById("autoRateMeta");
      if (rateMeta) {
        rateMeta.textContent = `Taxa aplicada: ${engine.formatNumber(snap.appliedRatePct, 2)}% a.m.`;
      }

      const clientSub = document.getElementById("autoClientSubLabel");
      if (clientSub) {
        clientSub.textContent = snap.bankName;
      }

      const clientMain = document.getElementById("autoClientMain");
      if (clientMain) {
        if (snap.financedPrincipal <= 0) {
          clientMain.textContent =
            snap.changeBack > 0
              ? `À Vista • Troco R$ ${engine.formatNumber(snap.changeBack, 2)}`
              : "Pagamento à Vista";
        } else {
          clientMain.textContent = `${snap.term}x de R$ ${engine.formatNumber(snap.pmt, 2)}`;
        }
      }

      const clientBreak = document.getElementById("autoClientBreak");
      if (clientBreak) {
        const parts = [
          `<span>Veículo: <strong>R$ ${engine.formatNumber(snap.salePrice, 2)}</strong></span>`,
          `<span>Entrada: <strong>R$ ${engine.formatNumber(snap.downPayment, 2)}</strong></span>`,
          `<span>Financiado: <strong>R$ ${engine.formatNumber(snap.financedPrincipal, 2)}</strong></span>`,
        ];
        if (snap.balloonValue > 0) {
          parts.push(`<span>Balão Final: <strong>R$ ${engine.formatNumber(snap.balloonValue, 2)}</strong></span>`);
        }
        clientBreak.innerHTML = parts.join("");
      }

      const mgrPct = document.getElementById("autoMgrPctLabel");
      if (mgrPct) {
        mgrPct.textContent = `${engine.formatNumber(snap.netPct, 2)}% s/ venda`;
      }

      const mgrMain = document.getElementById("autoMgrMain");
      if (mgrMain) {
        mgrMain.textContent = `R$ ${engine.formatNumber(snap.netProfit, 2)}`;
        mgrMain.classList.toggle("pos", snap.netProfit > 0);
        mgrMain.classList.toggle("neg", snap.netProfit < 0);
      }

      const mgrBreak = document.getElementById("autoMgrBreak");
      if (mgrBreak) {
        const mParts = [
          `<span>${snap.frontLabel}: <strong>${snap.frontMargin >= 0 ? "+" : ""}${engine.formatNumber(snap.frontMargin, 2)}</strong></span>`,
          `<span>Bônus: <strong>+${engine.formatNumber(snap.bonusValue, 2)}</strong></span>`,
          `<span>Retorno: <strong>+${engine.formatNumber(snap.bankReturnValue, 2)}</strong></span>`,
        ];
        if (snap.tradeActive && Math.abs(snap.tradeSpread) > 0.005) {
          const sign = snap.tradeSpread >= 0 ? "+" : "";
          const col = snap.tradeSpread >= 0 ? "#4ade80" : "#f87171";
          mParts.push(
            `<span>Troca: <strong style="color:${col};">${sign}${engine.formatNumber(snap.tradeSpread, 2)}</strong></span>`
          );
        }
        mParts.push(`<span>Cortesias: <strong>-${engine.formatNumber(snap.courtesiesCost, 2)}</strong></span>`);
        mgrBreak.innerHTML = mParts.join("");
      }
    };

    const padInputs = [
      inpPrice,
      inpCost,
      inpDisc,
      inpVdComm,
      inpDown,
      inpTerm,
      inpRate,
      inpReturn,
      inpBonus,
      inpCourtesy,
    ].filter(Boolean);

    setupInlineNumpad(
      padInputs,
      document.getElementById("autoInlinePad"),
      syncInputsToDeal,
      null,
      {
        docked: true,
        activeLabelEl: document.getElementById("autoActiveFieldLabel"),
      }
    );

    modalBody.querySelectorAll("[data-pull-target]").forEach((btn) => {
      btn.addEventListener("click", () => {
        haptic();
        engine.commitEntry();
        const target = document.getElementById(btn.dataset.pullTarget);
        if (!target) return;
        const val = Math.abs(engine.X || 0);
        target.value = val > 0 ? String(Math.round(val * 100) / 100).replace(".", ",") : "0";
        syncInputsToDeal();
      });
    });

    modalBody.querySelectorAll("[data-disc0-unit]").forEach((btn) => {
      btn.addEventListener("click", () => {
        haptic();
        const u = btn.dataset.disc0Unit;
        if (autoDeal.discountUnit === u) return;
        autoDeal.discountUnit = u;
        inpDisc.dataset.numfmt = u === "PCT" ? "pct" : "brl";
        autoDeal.discount = u === "PCT" ? "2,00" : "2.000,00";
        inpDisc.value = autoDeal.discount;
        saveAutoDeal();
        modalBody.querySelectorAll("[data-disc0-unit]").forEach((b) =>
          b.classList.toggle("active", b.dataset.disc0Unit === u)
        );
        refreshAutoLiveDom();
      });
    });

    modalBody.querySelectorAll("[data-useddisc-unit]").forEach((btn) => {
      btn.addEventListener("click", () => {
        haptic();
        const u = btn.dataset.useddiscUnit;
        if (autoDeal.usedDiscUnit === u) return;
        autoDeal.usedDiscUnit = u;
        inpDisc.dataset.numfmt = u === "PCT" ? "pct" : "brl";
        autoDeal.usedDiscount = u === "PCT" ? "2,00" : "1.000,00";
        inpDisc.value = autoDeal.usedDiscount;
        saveAutoDeal();
        modalBody.querySelectorAll("[data-useddisc-unit]").forEach((b) =>
          b.classList.toggle("active", b.dataset.useddiscUnit === u)
        );
        refreshAutoLiveDom();
      });
    });

    modalBody.querySelectorAll("[data-vddisc-unit]").forEach((btn) => {
      btn.addEventListener("click", () => {
        haptic();
        const u = btn.dataset.vddiscUnit;
        if (autoDeal.vdDiscUnit === u) return;
        autoDeal.vdDiscUnit = u;
        inpDisc.dataset.numfmt = u === "PCT" ? "pct" : "brl";
        autoDeal.vdDiscount = u === "PCT" ? "10,00" : "12.000,00";
        inpDisc.value = autoDeal.vdDiscount;
        saveAutoDeal();
        modalBody.querySelectorAll("[data-vddisc-unit]").forEach((b) =>
          b.classList.toggle("active", b.dataset.vddiscUnit === u)
        );
        refreshAutoLiveDom();
      });
    });

    modalBody.querySelectorAll("[data-vdcomm-unit]").forEach((btn) => {
      btn.addEventListener("click", () => {
        haptic();
        const u = btn.dataset.vdcommUnit;
        if (autoDeal.vdCommUnit === u) return;
        autoDeal.vdCommUnit = u;
        if (inpVdComm) inpVdComm.dataset.numfmt = u === "PCT" ? "pct" : "brl";
        autoDeal.vdCommInput = u === "PCT" ? engine.formatNumber(autoConfig.vdCommPct, 2) : "4.500,00";
        if (inpVdComm) inpVdComm.value = autoDeal.vdCommInput;
        saveAutoDeal();
        modalBody.querySelectorAll("[data-vdcomm-unit]").forEach((b) =>
          b.classList.toggle("active", b.dataset.vdcommUnit === u)
        );
        refreshAutoLiveDom();
      });
    });

    modalBody.querySelectorAll("[data-bonus-unit]").forEach((btn) => {
      btn.addEventListener("click", () => {
        haptic();
        const u = btn.dataset.bonusUnit;
        if (autoDeal.bonusUnit === u) return;
        autoDeal.bonusUnit = u;
        inpBonus.dataset.numfmt = u === "PCT" ? "pct" : "brl";
        autoDeal.bonusInput = u === "PCT" ? "2,00" : "3.000,00";
        inpBonus.value = autoDeal.bonusInput;
        saveAutoDeal();
        modalBody.querySelectorAll("[data-bonus-unit]").forEach((b) =>
          b.classList.toggle("active", b.dataset.bonusUnit === u)
        );
        refreshAutoLiveDom();
      });
    });

    modalBody.querySelectorAll("[data-ret-unit]").forEach((btn) => {
      btn.addEventListener("click", () => {
        haptic();
        const newUnit = btn.dataset.retUnit;
        if (autoDeal.returnUnit === newUnit) return;
        autoDeal.returnUnit = newUnit;
        inpReturn.dataset.numfmt = newUnit === "PCT" ? "pct" : "brl";
        autoDeal.returnInput = newUnit === "PCT" ? "2,40" : "2.000,00";
        inpReturn.value = autoDeal.returnInput;
        saveAutoDeal();
        modalBody.querySelectorAll("[data-ret-unit]").forEach((b) =>
          b.classList.toggle("active", b.dataset.retUnit === autoDeal.returnUnit)
        );
        refreshAutoLiveDom();
      });
    });

    modalBody.querySelectorAll("[data-auto-seg]").forEach((btn) => {
      btn.addEventListener("click", () => {
        haptic();
        autoDeal.segment = btn.dataset.autoSeg;
        saveAutoDeal();
        renderAutoModal();
      });
    });

    modalBody.querySelectorAll("[data-auto-bank]").forEach((btn) => {
      btn.addEventListener("click", () => {
        haptic();
        const idx = parseInt(btn.dataset.autoBank, 10) || 0;
        autoDeal.bankIdx = idx;
        if (autoConfig.banks[idx]) {
          autoDeal.ratePct = engine.formatNumber(autoConfig.banks[idx].baseRate, 2);
          inpRate.value = autoDeal.ratePct;
        }
        saveAutoDeal();
        modalBody.querySelectorAll("[data-auto-bank]").forEach((b) =>
          b.classList.toggle("active", parseInt(b.dataset.autoBank, 10) === idx)
        );
        refreshAutoLiveDom();
      });
    });

    document.getElementById("autoBalloonBtn").addEventListener("click", (ev) => {
      haptic();
      autoDeal.balloonOn = !autoDeal.balloonOn;
      saveAutoDeal();
      ev.currentTarget.classList.toggle("toggle-on", autoDeal.balloonOn);
      refreshAutoLiveDom();
    });

    document.getElementById("autoFeesBtn").addEventListener("click", (ev) => {
      haptic();
      autoDeal.includeFees = !autoDeal.includeFees;
      saveAutoDeal();
      ev.currentTarget.classList.toggle("toggle-on", autoDeal.includeFees);
      refreshAutoLiveDom();
    });

    document.getElementById("autoToLcdBtn").addEventListener("click", () => {
      const snap = computeAutoDealSnapshot();
      const targetVal = snap.financedPrincipal > 0 ? snap.pmt : snap.salePrice;
      if (!Number.isFinite(targetVal)) return;
      haptic();
      engine.commitEntry();
      if (engine.mode === "RPN" && engine.stackLift) engine.liftStack();
      engine.X = parseFloat(targetVal.toFixed(2));
      engine.stackLift = true;
      engine.tvmJustUsed = false;
      engine.saveToLocalStorage();
      closeModal();
    });

    document.getElementById("autoSaveDealBtn").addEventListener("click", () => {
      const snap = computeAutoDealSnapshot();
      haptic();
      const segLabel =
        snap.seg === "0KM" ? "0km Varejo" : snap.seg === "VD" ? "Venda Direta" : "Seminovo";
      const title = `${segLabel} R$ ${engine.formatNumber(snap.salePrice, 2)}`;
      const clientLine =
        snap.financedPrincipal > 0
          ? `Ent. ${engine.formatNumber(snap.downPayment, 2)} + ${snap.term}x R$ ${engine.formatNumber(snap.pmt, 2)} (${snap.bankName})`
          : `À Vista R$ ${engine.formatNumber(snap.salePrice, 2)}`;

      autoSavedDeals.unshift({
        title,
        clientLine,
        netProfit: snap.netProfit,
        dealCopy: JSON.parse(JSON.stringify(autoDeal)),
      });
      if (autoSavedDeals.length > 6) autoSavedDeals.length = 6;
      saveAutoSavedList();

      engine.addHistory(
        `Ficha ${title} | ${snap.term}x ${engine.formatNumber(snap.pmt, 2)}`,
        snap.netProfit,
        "AUTO"
      );
      engine.saveToLocalStorage();
      render();
      renderAutoModal();
    });

    document.getElementById("autoShareClientBtn").addEventListener("click", () => {
      const snap = computeAutoDealSnapshot();
      haptic();
      const segTitle =
        snap.seg === "0KM"
          ? "Veículo 0km"
          : snap.seg === "VD"
          ? "Venda Direta 0km"
          : "Veículo Seminovo";
      const lines = [`*Proposta Comercial — ${segTitle}*`];
      if ((snap.seg === "0KM" || snap.seg === "VD") && snap.discountAmount > 0) {
        lines.push(`• Preço Público: R$ ${engine.formatNumber(snap.tablePrice, 2)}`);
        lines.push(`• Valor com Desconto: *R$ ${engine.formatNumber(snap.salePrice, 2)}*`);
      } else {
        lines.push(`• Valor do Veículo: *R$ ${engine.formatNumber(snap.salePrice, 2)}*`);
      }
      if (snap.downPayment > 0) {
        lines.push(`• Entrada / Troca: R$ ${engine.formatNumber(snap.downPayment, 2)}`);
      }
      if (snap.changeBack > 0) {
        lines.push(`• Troco na Troca: R$ ${engine.formatNumber(snap.changeBack, 2)}`);
      }
      if (snap.financedPrincipal > 0) {
        lines.push(`• Financiamento: *${snap.term}x de R$ ${engine.formatNumber(snap.pmt, 2)}*`);
        if (snap.balloonValue > 0) {
          lines.push(`• Parcela Final Residual: R$ ${engine.formatNumber(snap.balloonValue, 2)}`);
        }
      } else {
        lines.push(`• Pagamento à Vista`);
      }
      lines.push(`_Simulação sujeita à aprovação de crédito._`);
      shareViaWhatsApp(lines.join("\n"));
    });

    refreshAutoLiveDom();
  }

  // ===========================================================================
  // Anonymous Device Telemetry & Owner Analytics Panel (Supabase RPC)
  // ===========================================================================
  const SUPABASE_RPC_BASE = "https://zczetgwgcmwdaiwvwnep.supabase.co/rest/v1/rpc/";
  const SUPABASE_PUB_KEY = "sb_publishable_FnoTfGLO75J652fLQUpYrQ_-tlzXnlD";
  const DEVICE_UUID_KEY = "gr14a_device_uuid_v1";
  const APP_RELEASE_VERSION = "3.0.0";

  let adminUnlockedPin = "";
  let adminStatsCache = null;
  let adminLoading = false;
  let adminPinChangeOpen = false;
  let bootTelemetrySent = false;

  function escHtml(val) {
    return String(val == null ? "" : val)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function callSupabaseRpc(rpcName, payload) {
    const bodyJson = JSON.stringify(payload || {});
    if (
      window.AndroidBridge &&
      typeof window.AndroidBridge.postSupabaseRpc === "function"
    ) {
      return new Promise((resolve, reject) => {
        const id = "s" + nativeReqSeq++;
        const timer = setTimeout(() => {
          delete nativeHttpPending[id];
          reject(new Error("timeout"));
        }, 9000);
        nativeHttpPending[id] = (raw) => {
          clearTimeout(timer);
          try {
            if (!raw) return reject(new Error("empty"));
            resolve(JSON.parse(raw));
          } catch (err) {
            reject(err);
          }
        };
        window.AndroidBridge.postSupabaseRpc(id, rpcName, bodyJson);
      });
    }

    return fetch(SUPABASE_RPC_BASE + rpcName, {
      method: "POST",
      headers: {
        apikey: SUPABASE_PUB_KEY,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: bodyJson,
    }).then((r) => {
      if (!r.ok) throw new Error("HTTP " + r.status);
      return r.json();
    });
  }

  function getOrCreateDeviceId() {
    try {
      const existing = localStorage.getItem(DEVICE_UUID_KEY);
      if (existing && existing.length >= 12 && existing.length <= 80) {
        return existing;
      }
    } catch (_) {}

    let uuid = "";
    if (window.crypto && typeof window.crypto.randomUUID === "function") {
      uuid = window.crypto.randomUUID();
    } else {
      const rnd = (n) => {
        let out = "";
        for (let i = 0; i < n; i++) {
          out += Math.floor(Math.random() * 16).toString(16);
        }
        return out;
      };
      uuid = `${rnd(8)}-${rnd(4)}-4${rnd(3)}-a${rnd(3)}-${rnd(12)}`;
    }

    try {
      localStorage.setItem(DEVICE_UUID_KEY, uuid);
    } catch (_) {}
    return uuid;
  }

  function detectDeviceTelemetryMeta() {
    const isApk = Boolean(
      window.AndroidBridge &&
        typeof window.AndroidBridge.isNativeApk === "function" &&
        window.AndroidBridge.isNativeApk()
    );
    const ua = navigator.userAgent || "";

    if (isApk) {
      let model = "";
      try {
        if (typeof window.AndroidBridge.getDeviceModel === "function") {
          model = String(window.AndroidBridge.getDeviceModel() || "").trim();
        }
      } catch (_) {}
      if (!model) {
        const m = ua.match(/Android\s+([0-9.]+);\s*([^;)]+)/i);
        if (m) {
          const rawMod = m[2].replace(/\s*Build\/.*/i, "").trim();
          model = `${rawMod || "Android"} (Android ${m[1]})`;
        } else {
          model = "Android APK";
        }
      }
      return { platform: "android_apk", deviceLabel: model.slice(0, 120) };
    }

    const isIos =
      /iPad|iPhone|iPod/.test(ua) ||
      (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    if (isIos) {
      const verMatch = ua.match(/OS\s+(\d+[_\d]*)/i);
      const ver = verMatch ? verMatch[1].replace(/_/g, ".") : "";
      const kind = /iPad/.test(ua) || navigator.platform === "MacIntel" ? "iPad" : "iPhone";
      return {
        platform: "ios_pwa",
        deviceLabel: (ver ? `${kind} (iOS ${ver})` : `${kind} (iOS)`).slice(0, 120),
      };
    }

    if (/Android/i.test(ua)) {
      const m = ua.match(/Android\s+([0-9.]+)(?:;\s*([^;)]+))?/i);
      const ver = m && m[1] ? m[1] : "";
      let rawMod = m && m[2] ? m[2].replace(/\s*Build\/.*/i, "").trim() : "";
      if (rawMod === "K" || rawMod.length <= 1) rawMod = "";
      const label = rawMod
        ? `${rawMod} (Android ${ver})`
        : ver
        ? `Android WebApp (Android ${ver})`
        : "Android WebApp";
      return { platform: "android_pwa", deviceLabel: label.slice(0, 120) };
    }

    const deskOs = /Windows/i.test(ua)
      ? "Windows"
      : /Mac/i.test(ua)
      ? "Mac"
      : /Linux/i.test(ua)
      ? "Linux"
      : "Web";
    return { platform: "web", deviceLabel: `Navegador (${deskOs})` };
  }

  function sendTelemetryPing(openedAuto) {
    const host = window.location.hostname || "";
    if (host === "localhost" || host === "127.0.0.1") {
      return;
    }
    const isApk = Boolean(
      window.AndroidBridge &&
        typeof window.AndroidBridge.isNativeApk === "function" &&
        window.AndroidBridge.isNativeApk()
    );
    if (window.location.protocol === "file:" && !isApk) {
      return;
    }

    const deviceId = getOrCreateDeviceId();
    const meta = detectDeviceTelemetryMeta();
    callSupabaseRpc("ping_device", {
      p_device_id: deviceId,
      p_platform: meta.platform,
      p_device_label: meta.deviceLabel,
      p_app_version: APP_RELEASE_VERSION,
      p_opened_auto: Boolean(openedAuto),
    }).catch(() => {});
  }

  function formatPlatformBadge(plat) {
    if (plat === "android_apk") return '<span class="admin-plat-badge apk">Android APK</span>';
    if (plat === "ios_pwa") return '<span class="admin-plat-badge ios">iPhone iOS</span>';
    if (plat === "android_pwa") return '<span class="admin-plat-badge pwa">Android Web</span>';
    return '<span class="admin-plat-badge web">Web</span>';
  }

  async function loadAdminStatsWithPin(pinCandidate) {
    adminLoading = true;
    renderModalContent();
    try {
      const res = await callSupabaseRpc("get_admin_stats", { p_pin: pinCandidate });
      adminLoading = false;
      if (res && res.authorized === true) {
        adminUnlockedPin = pinCandidate;
        adminStatsCache = res;
        renderModalContent();
        return { ok: true };
      }
      return { ok: false, reason: "wrong_pin" };
    } catch (_) {
      adminLoading = false;
      return { ok: false, reason: "network" };
    }
  }

  function renderAdminModal() {
    if (!adminUnlockedPin || !adminStatsCache) {
      modalBody.innerHTML = `
        <div class="admin-top-row">
          <button id="adminBackBtn" type="button" class="m-tab">← Voltar</button>
          <span style="font-size:0.72rem; color:#a78bfa;">Acesso exclusivo do proprietário</span>
        </div>
        <div class="admin-pin-box">
          <div class="admin-pin-title">🔒 Digite o PIN Administrativo</div>
          <div class="m-row" style="justify-content:center; margin-bottom:6px;">
            <input id="adminPinInput" class="m-input admin-pin-inp" type="text" readonly inputmode="none" data-numfmt="pin" placeholder="PIN" value="" />
            <button id="adminUnlockBtn" type="button" class="m-btn">${adminLoading ? "Consultando..." : "Entrar"}</button>
          </div>
          <div id="adminPinErr" class="admin-err hidden">PIN incorreto. Tente novamente.</div>
          <div id="adminPinInlinePad" class="inline-numpad" style="margin-top:6px;"></div>
        </div>
      `;

      document.getElementById("adminBackBtn").addEventListener("click", () => {
        haptic();
        activeModalTab = "INFO";
        updateModalTabs();
        renderModalContent();
      });

      const pinInp = document.getElementById("adminPinInput");
      const unlockBtn = document.getElementById("adminUnlockBtn");
      const errEl = document.getElementById("adminPinErr");

      const submitPin = async () => {
        const val = String(pinInp.value || "").trim();
        if (val.length < 4) {
          errEl.textContent = "Informe o PIN de 4 a 8 dígitos.";
          errEl.classList.remove("hidden");
          return;
        }
        errEl.classList.add("hidden");
        unlockBtn.textContent = "Consultando...";
        unlockBtn.disabled = true;
        const out = await loadAdminStatsWithPin(val);
        if (!out.ok && activeModalTab === "ADMIN" && !adminUnlockedPin) {
          renderAdminModal();
          const freshErr = document.getElementById("adminPinErr");
          if (freshErr) {
            freshErr.textContent =
              out.reason === "network"
                ? "Sem conexão no momento. Verifique a internet."
                : "PIN incorreto. Tente novamente.";
            freshErr.classList.remove("hidden");
          }
        }
      };

      unlockBtn.addEventListener("click", submitPin);
      const padCtrl = setupInlineNumpad(
        [pinInp],
        document.getElementById("adminPinInlinePad"),
        null,
        submitPin
      );
      padCtrl.activateInput(0);
      return;
    }

    const s = adminStatsCache;
    const bp = s.by_platform || {};
    const devices = Array.isArray(s.recent_devices) ? s.recent_devices : [];

    let rowsHtml = "";
    if (devices.length === 0) {
      rowsHtml = `<tr><td colspan="6" class="admin-empty-td">Nenhuma instalação registrada ainda. Assim que os clientes abrirem o app atualizado, aparecerão aqui em tempo real.</td></tr>`;
    } else {
      devices.forEach((d) => {
        rowsHtml += `
          <tr>
            <td>${formatPlatformBadge(d.platform)}</td>
            <td class="admin-dev-lbl">${escHtml(d.device_label || "Aparelho")}</td>
            <td>${escHtml(d.installed_br || "—")}</td>
            <td>${escHtml(d.last_seen_br || "—")}</td>
            <td style="text-align:center;"><strong>${Number(d.sessions_count) || 1}</strong></td>
            <td style="text-align:center;">${Number(d.auto_desk_opens) || 0}</td>
          </tr>
        `;
      });
    }

    modalBody.innerHTML = `
      <div class="admin-top-row">
        <button id="adminBackBtn" type="button" class="m-tab">← Voltar</button>
        <div style="display:flex; gap:6px; align-items:center;">
          <button id="adminToggleChangePinBtn" type="button" class="m-tab">${adminPinChangeOpen ? "✕ Fechar PIN" : "🔑 Alterar PIN"}</button>
          <button id="adminRefreshBtn" type="button" class="m-btn">${adminLoading ? "Atualizando..." : "↻ Atualizar"}</button>
        </div>
      </div>

      ${
        adminPinChangeOpen
          ? `<div class="admin-change-pin-panel">
              <div class="m-row" style="margin-bottom:4px;">
                <span style="font-size:0.72rem; color:#e9d5ff;">Novo PIN (4 a 8 números):</span>
                <input id="adminNewPinInput" class="m-input admin-pin-inp" type="text" readonly inputmode="none" data-numfmt="pin" placeholder="Novo PIN" value="" />
                <button id="adminSaveNewPinBtn" type="button" class="m-btn">Salvar PIN</button>
              </div>
              <div id="adminChangePinMsg" class="admin-err hidden"></div>
              <div id="adminChangePinPad" class="inline-numpad" style="margin-top:4px;"></div>
            </div>`
          : ""
      }

      <div class="admin-kpi-grid">
        <div class="admin-kpi-card highlight">
          <div class="admin-kpi-lbl">TOTAL INSTALADOS</div>
          <div class="admin-kpi-val">${Number(s.total_installed) || 0}</div>
          <div class="admin-kpi-sub">APK: ${Number(bp.android_apk) || 0} • iPhone: ${Number(bp.ios_pwa) || 0} • Web: ${(Number(bp.android_pwa) || 0) + (Number(bp.web) || 0)}</div>
        </div>
        <div class="admin-kpi-card">
          <div class="admin-kpi-lbl">ATIVOS HOJE (24H)</div>
          <div class="admin-kpi-val">${Number(s.active_24h) || 0}</div>
          <div class="admin-kpi-sub">Abriram nas últimas 24h</div>
        </div>
        <div class="admin-kpi-card">
          <div class="admin-kpi-lbl">ATIVOS 7 DIAS</div>
          <div class="admin-kpi-val">${Number(s.active_7d) || 0}</div>
          <div class="admin-kpi-sub">30 dias: ${Number(s.active_30d) || 0} aparelhos</div>
        </div>
        <div class="admin-kpi-card warn">
          <div class="admin-kpi-lbl">INATIVOS 30D+</div>
          <div class="admin-kpi-val">${Number(s.inactive_30d) || 0}</div>
          <div class="admin-kpi-sub">Sem abrir há +30 dias</div>
        </div>
      </div>

      <div class="m-table-wrap admin-table-wrap">
        <table class="m-table admin-table">
          <thead>
            <tr>
              <th style="text-align:left;">Sistema</th>
              <th style="text-align:left;">Aparelho</th>
              <th style="text-align:left;">Instalado</th>
              <th style="text-align:left;">Último Uso</th>
              <th style="text-align:center;">Uso</th>
              <th style="text-align:center;">Auto</th>
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>
      </div>
    `;

    document.getElementById("adminBackBtn").addEventListener("click", () => {
      haptic();
      adminPinChangeOpen = false;
      activeModalTab = "INFO";
      updateModalTabs();
      renderModalContent();
    });

    document.getElementById("adminRefreshBtn").addEventListener("click", () => {
      haptic();
      loadAdminStatsWithPin(adminUnlockedPin);
    });

    document.getElementById("adminToggleChangePinBtn").addEventListener("click", () => {
      haptic();
      adminPinChangeOpen = !adminPinChangeOpen;
      renderModalContent();
    });

    if (adminPinChangeOpen) {
      const newPinInp = document.getElementById("adminNewPinInput");
      const saveBtn = document.getElementById("adminSaveNewPinBtn");
      const msgEl = document.getElementById("adminChangePinMsg");

      const saveNewPin = async () => {
        const nextPin = String(newPinInp.value || "").trim();
        if (nextPin.length < 4) {
          msgEl.style.color = "#fca5a5";
          msgEl.textContent = "O novo PIN deve ter no mínimo 4 dígitos.";
          msgEl.classList.remove("hidden");
          return;
        }
        saveBtn.textContent = "Salvando...";
        saveBtn.disabled = true;
        try {
          const res = await callSupabaseRpc("change_admin_pin", {
            p_old_pin: adminUnlockedPin,
            p_new_pin: nextPin,
          });
          if (res && res.ok) {
            adminUnlockedPin = nextPin;
            adminPinChangeOpen = false;
            renderModalContent();
          } else {
            saveBtn.textContent = "Salvar PIN";
            saveBtn.disabled = false;
            msgEl.style.color = "#fca5a5";
            msgEl.textContent = "Não foi possível alterar o PIN.";
            msgEl.classList.remove("hidden");
          }
        } catch (_) {
          saveBtn.textContent = "Salvar PIN";
          saveBtn.disabled = false;
          msgEl.style.color = "#fca5a5";
          msgEl.textContent = "Erro de conexão ao salvar o novo PIN.";
          msgEl.classList.remove("hidden");
        }
      };

      saveBtn.addEventListener("click", saveNewPin);
      const padCtrl = setupInlineNumpad(
        [newPinInp],
        document.getElementById("adminChangePinPad"),
        null,
        saveNewPin
      );
      padCtrl.activateInput(0);
    }
  }

  function renderModalContent() {
    if (activeModalTab === "AUTO") {
      renderAutoModal();
      return;
    }
    if (activeModalTab === "ADMIN") {
      renderAdminModal();
      return;
    }

    if (activeModalTab === "HIST") {
      const items = engine.history || [];

      let listSectionHtml = "";
      if (items.length === 0) {
        listSectionHtml = `
          <div style="padding:12px 8px; text-align:center; color:#c4b5fd; font-size:0.76rem;">
            Nenhuma conta gravada ainda. Suas últimas 10 contas aparecerão aqui.
          </div>
        `;
      } else {
        let listHtml = "";
        items.forEach((h, idx) => {
          listHtml += `
            <div class="hist-item" data-hidx="${idx}" title="Toque para puxar este resultado para o visor">
              <div class="hist-left">
                <div class="hist-meta">
                  ${h.tag ? `<span class="hist-tag">${h.tag}</span>` : ""}
                  <span>${h.time || ""}</span>
                </div>
                <div class="hist-expr">${h.expr}</div>
              </div>
              <div class="hist-res">= ${engine.formatNumber(h.value)}${h.tag === "MARGEM" ? "%" : ""}</div>
            </div>
          `;
        });
        listSectionHtml = `
          <div style="font-size:0.7rem; color:#a78bfa; margin-bottom:5px;">
            Últimas contas (até 10 — toque para jogar no visor):
          </div>
          <div class="hist-list">${listHtml}</div>
          <div class="m-row" style="justify-content:space-between; margin-bottom:0;">
            <button id="mClearHist" class="m-tab" type="button">🗑 Limpar Histórico</button>
            <button id="mWaHist" class="m-btn wa" type="button">Enviar Histórico no WhatsApp</button>
          </div>
        `;
      }

      modalBody.innerHTML = `
        <div class="market-strip">
          <div id="mktUsdCard" class="market-pill" title="Toque para enviar o valor do Dólar para o visor">
            <div class="market-pill-left">
              <span class="market-pill-title">💵 DÓLAR HOJE</span>
              <span id="mktUsdMeta" class="market-pill-meta">Banco Central</span>
            </div>
            <div id="mktUsdVal" class="market-pill-val">—</div>
          </div>
          <div id="mktIpcaCard" class="market-pill" title="Toque para enviar o IPCA 12m para o visor">
            <div class="market-pill-left">
              <span class="market-pill-title">📈 INFLAÇÃO IPCA (12M)</span>
              <span id="mktIpcaMeta" class="market-pill-meta">Banco Central</span>
            </div>
            <div id="mktIpcaVal" class="market-pill-val">—</div>
          </div>
          <button id="mktRefreshBtn" class="market-refresh-btn" type="button" title="Atualizar Dólar e IPCA agora">↻</button>
        </div>
        ${listSectionHtml}
      `;

      updateMarketDomIfVisible();
      refreshMarketIndicators(false);

      document.getElementById("mktUsdCard").addEventListener("click", () => {
        if (!marketData.usd) return;
        haptic();
        engine.commitEntry();
        if (engine.mode === "RPN" && engine.stackLift) engine.liftStack();
        engine.X = marketData.usd;
        engine.stackLift = true;
        engine.tvmJustUsed = false;
        engine.saveToLocalStorage();
        closeModal();
      });

      document.getElementById("mktIpcaCard").addEventListener("click", () => {
        if (marketData.ipca12m === null) return;
        haptic();
        engine.commitEntry();
        if (engine.mode === "RPN" && engine.stackLift) engine.liftStack();
        engine.X = parseFloat(marketData.ipca12m.toFixed(4));
        engine.stackLift = true;
        engine.tvmJustUsed = false;
        engine.saveToLocalStorage();
        closeModal();
      });

      document.getElementById("mktRefreshBtn").addEventListener("click", () => {
        haptic();
        refreshMarketIndicators(true);
      });

      if (items.length > 0) {
        modalBody.querySelectorAll(".hist-item").forEach((row) => {
          row.addEventListener("click", () => {
            const idx = parseInt(row.dataset.hidx, 10);
            const item = items[idx];
            if (!item) return;
            haptic();
            engine.commitEntry();
            if (engine.mode === "RPN" && engine.stackLift) {
              engine.liftStack();
            }
            engine.X = item.value;
            engine.stackLift = true;
            engine.tvmJustUsed = false;
            engine.saveToLocalStorage();
            closeModal();
          });
        });

        document.getElementById("mClearHist").addEventListener("click", () => {
          haptic();
          engine.clearHistory();
          render();
          renderModalContent();
        });

        document.getElementById("mWaHist").addEventListener("click", () => {
          const lines = ["*GR14A - Graminho | Histórico de Contas*"];
          items.slice(0, 10).forEach((h) => {
            const suffix = h.tag === "MARGEM" ? "%" : "";
            lines.push(`• ${h.expr} = *${engine.formatNumber(h.value)}${suffix}*`);
          });
          shareViaWhatsApp(lines.join("\n"));
        });
      }
      return;
    }

    if (activeModalTab === "AMORT") {
      const sched = engine.generateAmortSchedule(amortSystem);
      const pvVal = Math.abs(engine.tvm.PV) > 0 ? Math.abs(engine.tvm.PV) : 50000;
      const iVal = engine.tvm.i > 0 ? engine.tvm.i : 1.5;
      const nVal = engine.tvm.n > 0 ? Math.round(engine.tvm.n) : 24;

      let rowsHtml = "";
      if (sched) {
        for (const r of sched.rows) {
          rowsHtml += `<tr><td>${r.period}</td><td>${engine.formatNumber(r.payment, 2)}</td><td>${engine.formatNumber(r.interest, 2)}</td><td>${engine.formatNumber(r.principal, 2)}</td><td>${engine.formatNumber(r.balance, 2)}</td></tr>`;
        }
      }

      modalBody.innerHTML = `
        <div class="m-row">
          <button class="m-tab ${amortSystem === "PRICE" ? "active" : ""}" data-sys="PRICE">PRICE</button>
          <button class="m-tab ${amortSystem === "SAC" ? "active" : ""}" data-sys="SAC">SAC</button>
          <span>PV:</span><input id="mPv" class="m-input" type="text" readonly inputmode="none" value="${engine.formatNumber(pvVal, 2)}" />
          <span>i%:</span><input id="mRate" class="m-input" style="width:70px" type="text" readonly inputmode="none" value="${engine.formatNumber(iVal, 2)}" />
          <span>n:</span><input id="mN" class="m-input" style="width:60px" type="text" readonly inputmode="none" data-intonly="1" value="${nVal}" />
          <button id="mCalcAmort" class="m-btn">Simular</button>
        </div>
        <div id="amortInlinePad" class="inline-numpad hidden" style="margin-bottom:8px;"></div>
        ${
          sched
            ? `<div class="m-table-wrap">
                <table class="m-table">
                  <thead><tr><th>#</th><th>Parcela</th><th>Juros</th><th>Amort.</th><th>Saldo</th></tr></thead>
                  <tbody>${rowsHtml}</tbody>
                </table>
              </div>
              <div class="m-row" style="justify-content:space-between;">
                <span>Total Juros: <strong>R$ ${engine.formatNumber(sched.totals.interest, 2)}</strong> | Total Pago: <strong>R$ ${engine.formatNumber(sched.totals.payment, 2)}</strong></span>
                <button id="mWaAmort" class="m-btn wa">Enviar no WhatsApp</button>
              </div>`
            : `<p>Toque em <strong>Simular</strong> para gerar a tabela completa.</p>`
        }
      `;

      const syncAmort = () => {
        engine.tvm.PV = Math.abs(parseNum(document.getElementById("mPv").value));
        engine.tvm.i = parseNum(document.getElementById("mRate").value);
        engine.tvm.n = Math.max(1, Math.min(600, parseInt(document.getElementById("mN").value, 10) || 12));
        engine.tvm.FV = 0;
        const pmt = engine.solveTVM("PMT");
        if (pmt !== null) engine.tvm.PMT = pmt;
        engine.saveToLocalStorage();
      };

      modalBody.querySelectorAll("[data-sys]").forEach((b) => {
        b.addEventListener("click", () => {
          syncAmort();
          amortSystem = b.dataset.sys;
          renderModalContent();
        });
      });

      document.getElementById("mCalcAmort").addEventListener("click", () => {
        syncAmort();
        renderModalContent();
      });

      setupInlineNumpad(
        [
          document.getElementById("mPv"),
          document.getElementById("mRate"),
          document.getElementById("mN"),
        ],
        document.getElementById("amortInlinePad"),
        null,
        () => {
          syncAmort();
          renderModalContent();
        }
      );

      const waBtn = document.getElementById("mWaAmort");
      if (waBtn && sched) {
        waBtn.addEventListener("click", () => {
          const p1 = sched.rows[0].payment;
          const pLast = sched.rows[sched.rows.length - 1].payment;
          shareViaWhatsApp(
            [
              `*GR14A — Simulação (${sched.system})*`,
              `• Valor (PV): R$ ${engine.formatNumber(sched.pv, 2)}`,
              `• Taxa (i): ${engine.formatNumber(sched.ratePct, 2)}% | Prazo: ${sched.n}x`,
              sched.system === "PRICE"
                ? `• *Parcela Fixa:* R$ ${engine.formatNumber(p1, 2)}`
                : `• *1ª Parcela:* R$ ${engine.formatNumber(p1, 2)} | *Última:* R$ ${engine.formatNumber(pLast, 2)}`,
              `• Total Juros: R$ ${engine.formatNumber(sched.totals.interest, 2)}`,
            ].join("\n")
          );
        });
      }
    } else if (activeModalTab === "CF") {
      const exp = engine.expandCashFlows();
      const npv = exp.length
        ? window.GR14AEngine.computeNPVFromExpanded(exp, engine.tvm.i / 100)
        : 0;

      modalBody.innerHTML = `
        <p style="margin-top:0">
          <strong>CF₀:</strong> ${engine.formatNumber(engine.cf0, 2)} |
          <strong>Séries CFj:</strong> ${engine.flows.length} |
          <strong>Taxa i:</strong> ${engine.formatNumber(engine.tvm.i, 2)}% |
          <strong>VPL atual:</strong> R$ ${engine.formatNumber(npv, 2)}
        </p>
        <p style="color:#9ca3af; font-size:0.75rem;">
          No teclado clássico: digite o aporte inicial, toque <code>CHS</code> → <code>g</code> → <code>CFo</code>. Digite cada retorno → <code>g</code> → <code>CFj</code> (e repetições → <code>g</code> → <code>Nj</code>). Depois informe a taxa em <code>i</code> e toque <code>f</code> → <code>NPV</code> (VPL) ou <code>f</code> → <code>IRR</code> (TIR).
        </p>
        <button id="mWaCf" class="m-btn wa">Enviar VPL/Fluxo no WhatsApp</button>
      `;

      document.getElementById("mWaCf").addEventListener("click", () => {
        shareViaWhatsApp(
          `*GR14A — Fluxo de Caixa*\n• CF₀: R$ ${engine.formatNumber(engine.cf0, 2)}\n• Taxa i: ${engine.formatNumber(engine.tvm.i, 2)}%\n• *VPL:* R$ ${engine.formatNumber(npv, 2)}`
        );
      });
    } else {
      modalBody.innerHTML = `
        <div class="m-row" style="margin-bottom:10px;">
          <button id="mToggleMode" class="m-btn">Modo Atual: ${engine.mode} (Toque p/ alternar RPN/ALG)</button>
          <button id="mToggleSep" class="m-btn">Separador: ${engine.commaDecimal ? "Brasil (1.000,00)" : "EUA (1,000.00)"}</button>
        </div>
        <div style="font-size:0.76rem; line-height:1.5; color:#d1d5db;">
          • <strong>Casas decimais:</strong> toque <strong style="color:#c084fc">f</strong> + número (<code>0</code> a <code>9</code>). Ex: <code>f</code> <code>2</code> = 2 casas.<br/>
          • <strong>Limpar Financeiro / Tudo:</strong> <strong style="color:#c084fc">f</strong> + <code>FIN</code> (em x⇄y) ou <strong style="color:#c084fc">f</strong> + <code>REG</code> (em CLx).<br/>
          • <strong>Alternar RPN / Algébrico:</strong> tecla <code>R/S</code>.<br/>
          • <strong>Alternar Vírgula / Ponto:</strong> tecla <code>ON</code> seguida de <code>•</code>.<br/>
          • <strong>Abrir este painel rápido:</strong> toque no ícone de histórico ou no brasão <strong>GR 14A</strong>.
        </div>
        <div style="margin-top:10px; padding-top:8px; border-top:1px solid rgba(168,85,247,0.2); display:flex; align-items:center; justify-content:space-between; gap:10px; flex-wrap:wrap; font-size:0.66rem; color:#9ca3af;">
          <span style="flex:1 1 280px;">
            <strong>GR14A — Graminho (v3.0.0)</strong> • Software financeiro independente com marca, identidade visual e código-fonte próprios desenvolvidos por Graminho, sem qualquer vínculo, afiliação ou endosso de terceiros. Seus cálculos ficam salvos exclusivamente no seu aparelho.
          </span>
          <button id="mOpenAdminBtn" type="button" class="m-tab admin-entry-btn" title="Painel exclusivo do proprietário">📊 Painel Admin</button>
        </div>
      `;

      document.getElementById("mToggleMode").addEventListener("click", () => {
        engine.toggleMode();
        render();
        renderModalContent();
      });
      document.getElementById("mToggleSep").addEventListener("click", () => {
        engine.toggleDecimalStyle();
        render();
        renderModalContent();
      });
      document.getElementById("mOpenAdminBtn").addEventListener("click", () => {
        haptic();
        activeModalTab = "ADMIN";
        updateModalTabs();
        if (adminUnlockedPin && !adminStatsCache) {
          loadAdminStatsWithPin(adminUnlockedPin);
        } else {
          renderModalContent();
        }
      });
    }
  }

  // ===========================================================================
  // Remote Auto-Update & Subscription / Lock Control (app-control.json)
  // ===========================================================================
  const CTRL_CACHE_KEY = "gr14a_remote_ctrl_v1";
  const SAVED_LICENSE_KEY = "gr14a_saved_license_hash_v1";
  const LOCAL_APK_VERSION_CODE = 18;

  // Pure-JS SHA-256 (works identically in file:// Android WebView & HTTPS browsers)
  function sha256Hex(ascii) {
    function rightRotate(value, amount) {
      return (value >>> amount) | (value << (32 - amount));
    }
    const mathPow = Math.pow;
    const maxWord = mathPow(2, 32);
    let result = "";
    const words = [];
    const bytes = unescape(encodeURIComponent(ascii));
    const asciiBitLength = bytes.length * 8;

    const hash = [];
    const k = [];
    let primeCounter = 0;
    const isComposite = {};
    for (let candidate = 2; primeCounter < 64; candidate++) {
      if (!isComposite[candidate]) {
        for (let i = 0; i < 313; i += candidate) isComposite[i] = candidate;
        hash[primeCounter] = (mathPow(candidate, 0.5) * maxWord) | 0;
        k[primeCounter++] = (mathPow(candidate, 1 / 3) * maxWord) | 0;
      }
    }

    let padded = bytes + "\x80";
    while ((padded.length % 64) - 56) padded += "\x00";
    for (let i = 0; i < padded.length; i++) {
      const j = padded.charCodeAt(i);
      words[i >> 2] |= j << (((3 - i) % 4) * 8);
    }
    words[words.length] = (asciiBitLength / maxWord) | 0;
    words[words.length] = asciiBitLength;

    for (let j = 0; j < words.length; ) {
      const w = words.slice(j, (j += 16));
      const oldHash = hash.slice(0);
      for (let i = 0; i < 64; i++) {
        const w15 = w[i - 15], w2 = w[i - 2];
        const a = hash[0], e = hash[4];
        const temp1 =
          hash[7] +
          (rightRotate(e, 6) ^ rightRotate(e, 11) ^ rightRotate(e, 25)) +
          ((e & hash[5]) ^ (~e & hash[6])) +
          k[i] +
          (w[i] =
            i < 16
              ? w[i]
              : (w[i - 16] +
                  (rightRotate(w15, 7) ^ rightRotate(w15, 18) ^ (w15 >>> 3)) +
                  w[i - 7] +
                  (rightRotate(w2, 17) ^ rightRotate(w2, 19) ^ (w2 >>> 10))) |
                0);
        const temp2 =
          (rightRotate(a, 2) ^ rightRotate(a, 13) ^ rightRotate(a, 22)) +
          ((a & hash[1]) ^ (a & hash[2]) ^ (hash[1] & hash[2]));
        hash.unshift((temp1 + temp2) | 0);
        hash[4] = (hash[4] + temp1) | 0;
        hash.pop();
      }
      for (let i = 0; i < 8; i++) hash[i] = (hash[i] + oldHash[i]) | 0;
    }

    for (let i = 0; i < 8; i++) {
      for (let j = 3; j + 1; j--) {
        const b = (hash[i] >> (j * 8)) & 255;
        result += (b < 16 ? "0" : "") + b.toString(16);
      }
    }
    return result;
  }

  window.__gr14aHashLicense = function (code) {
    return sha256Hex("GR14A_SALT:" + String(code || "").trim().toUpperCase());
  };

  function openExternalLink(url) {
    if (!url) return;
    if (window.AndroidBridge && typeof window.AndroidBridge.openExternalUrl === "function") {
      window.AndroidBridge.openExternalUrl(url);
      return;
    }
    window.open(url, "_blank", "noopener,noreferrer");
  }

  function applyRemoteControl(ctrl) {
    if (!ctrl || typeof ctrl !== "object") return;
    const gateOverlay = document.getElementById("remoteGateOverlay");
    const gateTitle = document.getElementById("gateTitle");
    const gateMsg = document.getElementById("gateMessage");
    const gateLicBox = document.getElementById("gateLicenseBox");
    const gateCodeInput = document.getElementById("gateCodeInput");
    const gateUnlockBtn = document.getElementById("gateUnlockBtn");
    const gateErr = document.getElementById("gateErrorMsg");
    const gatePrimaryBtn = document.getElementById("gatePrimaryActionBtn");
    const updatePill = document.getElementById("updateToastBtn");
    if (!gateOverlay) return;

    const isNativeApk = Boolean(
      window.AndroidBridge &&
        typeof window.AndroidBridge.isNativeApk === "function" &&
        window.AndroidBridge.isNativeApk()
    );
    const localVer =
      isNativeApk && typeof window.AndroidBridge.getAppVersionCode === "function"
        ? window.AndroidBridge.getAppVersionCode()
        : LOCAL_APK_VERSION_CODE;

    const remoteVer = Number(ctrl.versionCode) || LOCAL_APK_VERSION_CODE;
    const minForcedVer = Number(ctrl.forceUpdateBelowVersion) || 0;
    const apkUrl = ctrl.apkUrl || "https://github.com/warzonisoficial-gif/gr14a/raw/main/GR14A.apk";
    const waUrl = ctrl.whatsappSupportUrl || "https://wa.me/55";
    const mode = String(ctrl.accessMode || "FREE").toUpperCase();
    const allowedHashes = Array.isArray(ctrl.allowedCodeHashes) ? ctrl.allowedCodeHashes : [];

    // 1. Check mandatory APK update
    if (isNativeApk && localVer < minForcedVer) {
      gateTitle.textContent = `Atualização Obrigatória (${ctrl.versionName || "Nova Versão"})`;
      gateMsg.textContent = ctrl.updateMessage || "Baixe a nova versão para continuar utilizando a GR14A.";
      gateLicBox.classList.add("hidden");
      gateErr.classList.add("hidden");
      gatePrimaryBtn.textContent = "⬇ Baixar Nova Versão (APK)";
      gatePrimaryBtn.onclick = () => openExternalLink(apkUrl);
      gateOverlay.classList.remove("hidden");
      return;
    }

    // 2. Check optional APK update banner
    if (isNativeApk && remoteVer > localVer && updatePill) {
      updatePill.textContent = `⬆ Atualização GR14A ${ctrl.versionName || ""} disponível — Baixar`;
      updatePill.classList.remove("hidden");
      updatePill.onclick = () => openExternalLink(apkUrl);
    } else if (updatePill) {
      updatePill.classList.add("hidden");
    }

    // 3. Check Access Mode: FREE | LOCKED | LICENSE
    if (mode === "FREE") {
      gateOverlay.classList.add("hidden");
      return;
    }

    if (mode === "LOCKED") {
      gateTitle.textContent = ctrl.lockTitle || "GR14A — Acesso Bloqueado";
      gateMsg.textContent = ctrl.lockMessage || "Entre em contato para liberar o acesso ao aplicativo.";
      gateLicBox.classList.add("hidden");
      gateErr.classList.add("hidden");
      gatePrimaryBtn.textContent = "Falar no WhatsApp";
      gatePrimaryBtn.onclick = () => openExternalLink(waUrl);
      gateOverlay.classList.remove("hidden");
      return;
    }

    if (mode === "LICENSE") {
      let savedHash = "";
      try {
        savedHash = localStorage.getItem(SAVED_LICENSE_KEY) || "";
      } catch (_) {}

      if (savedHash && allowedHashes.includes(savedHash)) {
        gateOverlay.classList.add("hidden");
        return;
      }

      gateTitle.textContent = ctrl.lockTitle || "GR14A — Chave de Assinante";
      gateMsg.textContent =
        ctrl.lockMessage || "Insira sua chave de liberação ou fale no WhatsApp para adquirir seu acesso.";
      gateLicBox.classList.remove("hidden");
      gateErr.classList.add("hidden");
      gatePrimaryBtn.textContent = "Adquirir Chave no WhatsApp";
      gatePrimaryBtn.onclick = () => openExternalLink(waUrl);
      gateOverlay.classList.remove("hidden");

      gateUnlockBtn.onclick = () => {
        const candidateHash = window.__gr14aHashLicense(gateCodeInput.value);
        if (allowedHashes.includes(candidateHash)) {
          try {
            localStorage.setItem(SAVED_LICENSE_KEY, candidateHash);
          } catch (_) {}
          haptic();
          gateErr.classList.add("hidden");
          gateOverlay.classList.add("hidden");
        } else {
          gateErr.classList.remove("hidden");
        }
      };
    }
  }

  async function checkRemoteControl() {
    // Apply last known cached policy immediately (prevents airplane-mode bypass once locked)
    try {
      const cached = JSON.parse(localStorage.getItem(CTRL_CACHE_KEY) || "null");
      if (cached) applyRemoteControl(cached);
    } catch (_) {}

    if (window.location.hostname === "127.0.0.1" || window.location.hostname === "localhost") {
      try {
        const localCtrl = await fetch("./app-control.json?t=" + Date.now()).then((r) => r.json());
        applyRemoteControl(localCtrl);
      } catch (_) {}
      return;
    }

    const ts = Date.now();
    const urls = [
      "https://raw.githubusercontent.com/warzonisoficial-gif/gr14a/main/app-control.json?t=" + ts,
      "https://warzonisoficial-gif.github.io/gr14a/app-control.json?t=" + ts,
    ];

    for (const u of urls) {
      try {
        const ctrl = await fetchJson(u);
        if (ctrl && typeof ctrl.accessMode === "string") {
          try {
            localStorage.setItem(CTRL_CACHE_KEY, JSON.stringify(ctrl));
          } catch (_) {}
          applyRemoteControl(ctrl);
          return;
        }
      } catch (_) {}
    }
  }

  if ("serviceWorker" in navigator && window.location.protocol.startsWith("http")) {
    if (window.location.hostname === "127.0.0.1" || window.location.hostname === "localhost") {
      navigator.serviceWorker.getRegistrations().then((regs) => {
        regs.forEach((r) => r.unregister());
      });
    } else {
      const hadController = Boolean(navigator.serviceWorker.controller);
      let swRefreshing = false;
      navigator.serviceWorker.addEventListener("controllerchange", () => {
        if (!hadController || swRefreshing) return;
        swRefreshing = true;
        window.location.reload();
      });
      window.addEventListener("load", () => {
        navigator.serviceWorker
          .register("./sw.js", { updateViaCache: "none" })
          .then((reg) => {
            if (reg && typeof reg.update === "function") {
              reg.update().catch(() => {});
            }
          })
          .catch(() => {});
      });
    }
  }

  render();
  refreshMarketIndicators(false);
  checkRemoteControl();

  // ===========================================================================
  // Exclusive PWA Install Gate on Web Link (Calculator opens inside installed PWA)
  // ===========================================================================
  const PWA_UNLOCK_KEY = "gr14a_pwa_unlocked_v1";

  function isRunningInstalledPwa() {
    try {
      localStorage.removeItem(PWA_UNLOCK_KEY);
    } catch (_) {}
    if (window.location.search.includes("pwa=1")) {
      try {
        sessionStorage.setItem("gr14a_pwa_session", "1");
      } catch (_) {}
      return true;
    }
    try {
      if (sessionStorage.getItem("gr14a_pwa_session") === "1") return true;
    } catch (_) {}
    if (window.navigator.standalone === true) {
      return true;
    }
    if (
      window.matchMedia &&
      (window.matchMedia("(display-mode: standalone)").matches ||
        window.matchMedia("(display-mode: fullscreen)").matches ||
        window.matchMedia("(display-mode: minimal-ui)").matches ||
        window.matchMedia("(display-mode: window-controls-overlay)").matches)
    ) {
      return true;
    }
    if (document.referrer && document.referrer.startsWith("android-app://")) {
      return true;
    }
    if (
      window.AndroidBridge &&
      typeof window.AndroidBridge.isNativeApk === "function" &&
      window.AndroidBridge.isNativeApk()
    ) {
      return true;
    }
    return false;
  }

  (function setupPwaInstallGate() {
    const pwaGate = document.getElementById("pwaInstallGate");
    const chassis = document.querySelector(".calc-chassis");
    if (!pwaGate || !chassis) return;

    const isLocalDev =
      window.location.protocol === "file:" ||
      window.location.hostname === "localhost" ||
      window.location.hostname === "127.0.0.1";
    const forceInstallPreview = window.location.search.includes("install=1");

    function openCalculatorApp() {
      pwaGate.classList.add("hidden");
      chassis.classList.remove("hidden");
      render();
      if (!bootTelemetrySent) {
        bootTelemetrySent = true;
        sendTelemetryPing(false);
      }
    }

    if ((isLocalDev && !forceInstallPreview) || (!forceInstallPreview && isRunningInstalledPwa())) {
      openCalculatorApp();
      return;
    }

    // Running in a normal browser tab via the shared link -> show PWA Install Gate
    chassis.classList.add("hidden");
    pwaGate.classList.remove("hidden");

    const inAppWarn = document.getElementById("pwaInAppWarn");
    const promptBox = document.getElementById("pwaPromptActions");
    const installBtn = document.getElementById("pwaInstallBtn");
    const fallbackHint = document.getElementById("pwaFallbackHint");
    const copyUrlBtn = document.getElementById("pwaCopyUrlBtn");
    const iosSteps = document.getElementById("pwaIosSteps");
    const genericSteps = document.getElementById("pwaGenericSteps");
    const installedMsg = document.getElementById("pwaInstalledMsg");

    const ua = navigator.userAgent || "";
    const isIos =
      /iPad|iPhone|iPod/.test(ua) ||
      (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    const isInApp = /FBAN|FBAV|Instagram|WhatsApp|Line|wv/i.test(ua);

    let deferredPrompt = window.__gr14aDeferredPrompt || null;

    function syncDeferredPrompt() {
      if (window.__gr14aDeferredPrompt) {
        deferredPrompt = window.__gr14aDeferredPrompt;
      }
      updateInstallUi();
    }

    function updateInstallUi() {
      if (!forceInstallPreview && isRunningInstalledPwa()) {
        openCalculatorApp();
        return;
      }
      if (isInApp) {
        inAppWarn.classList.remove("hidden");
        promptBox.classList.add("hidden");
        iosSteps.classList.add("hidden");
        genericSteps.classList.add("hidden");
        return;
      }
      if (isIos && !deferredPrompt) {
        promptBox.classList.add("hidden");
        iosSteps.classList.remove("hidden");
        genericSteps.classList.add("hidden");
        return;
      }
      promptBox.classList.remove("hidden");
      iosSteps.classList.add("hidden");
      if (deferredPrompt) {
        genericSteps.classList.add("hidden");
        if (fallbackHint) fallbackHint.classList.add("hidden");
      }
    }

    window.addEventListener("gr14a-bip", syncDeferredPrompt);
    window.addEventListener("beforeinstallprompt", (e) => {
      e.preventDefault();
      window.__gr14aDeferredPrompt = e;
      deferredPrompt = e;
      updateInstallUi();
    });

    if (installBtn) {
      installBtn.addEventListener("click", async () => {
        if (window.__gr14aDeferredPrompt) {
          deferredPrompt = window.__gr14aDeferredPrompt;
        }
        if (!deferredPrompt) {
          if (fallbackHint) fallbackHint.classList.remove("hidden");
          if (genericSteps) genericSteps.classList.add("hidden");
          return;
        }
        deferredPrompt.prompt();
        try {
          const choice = await deferredPrompt.userChoice;
          if (choice && choice.outcome === "accepted") {
            promptBox.classList.add("hidden");
            if (fallbackHint) fallbackHint.classList.add("hidden");
            genericSteps.classList.add("hidden");
            installedMsg.classList.remove("hidden");
          }
        } catch (_) {}
        window.__gr14aDeferredPrompt = null;
        deferredPrompt = null;
      });
    }

    if (copyUrlBtn) {
      copyUrlBtn.addEventListener("click", async () => {
        const cleanUrl = "https://warzonisoficial-gif.github.io/gr14a/";
        try {
          if (navigator.clipboard && navigator.clipboard.writeText) {
            await navigator.clipboard.writeText(cleanUrl);
          } else {
            const ta = document.createElement("textarea");
            ta.value = cleanUrl;
            document.body.appendChild(ta);
            ta.select();
            document.execCommand("copy");
            document.body.removeChild(ta);
          }
          copyUrlBtn.textContent = "Link copiado — Cole no Chrome ou Safari";
          setTimeout(() => {
            copyUrlBtn.textContent = "Copiar link para abrir no Chrome / Safari";
          }, 2600);
        } catch (_) {}
      });
    }

    window.addEventListener("appinstalled", () => {
      window.__gr14aDeferredPrompt = null;
      deferredPrompt = null;
      promptBox.classList.add("hidden");
      if (fallbackHint) fallbackHint.classList.add("hidden");
      genericSteps.classList.add("hidden");
      installedMsg.classList.remove("hidden");
    });

    if (window.matchMedia) {
      const mq = window.matchMedia("(display-mode: standalone)");
      if (typeof mq.addEventListener === "function") {
        mq.addEventListener("change", updateInstallUi);
      }
    }

    updateInstallUi();
  })();
})();
