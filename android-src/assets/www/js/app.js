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
  const histCountBadge = document.getElementById("histCountBadge");
  const grBadgeBtn = document.getElementById("grBadgeBtn");
  const bottomBrandBtn = document.getElementById("bottomBrandBtn");

  const modalBackdrop = document.getElementById("modalBackdrop");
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
  // Haptics, Custom Bottom Nameplate & Render Loop
  // ===========================================================================
  const HAPTIC_PREF_KEY = "gr14a_haptic_on_v1";
  const CUSTOM_NAME_KEY = "gr14a_custom_nameplate_v1";
  const DEFAULT_NAMEPLATE = "GR14A - GRAMINHO";

  let hapticEnabled = true;
  let customNameplate = "";
  try {
    if (localStorage.getItem(HAPTIC_PREF_KEY) === "0") {
      hapticEnabled = false;
    }
    customNameplate = String(localStorage.getItem(CUSTOM_NAME_KEY) || "").trim();
  } catch (_) {}

  // Offscreen iOS 17.4+/18+ Safari Taptic Engine switch trigger
  let iosHapticLabel = null;
  try {
    const lbl = document.createElement("label");
    lbl.setAttribute("aria-hidden", "true");
    lbl.style.cssText =
      "position:fixed;left:-9999px;top:-9999px;width:1px;height:1px;opacity:0;pointer-events:none;overflow:hidden;";
    const chk = document.createElement("input");
    chk.type = "checkbox";
    chk.setAttribute("switch", "");
    lbl.appendChild(chk);
    document.body.appendChild(lbl);
    iosHapticLabel = lbl;
  } catch (_) {}

  function applyBottomNameplate() {
    if (!bottomBrandBtn) return;
    const clean = String(customNameplate || "").trim().toUpperCase().slice(0, 28);
    bottomBrandBtn.textContent = clean || DEFAULT_NAMEPLATE;
  }
  applyBottomNameplate();

  function haptic() {
    if (!hapticEnabled) return;
    try {
      if (window.AndroidBridge && typeof window.AndroidBridge.vibrate === "function") {
        window.AndroidBridge.vibrate(45);
        return;
      }
      if (typeof navigator.vibrate === "function") {
        navigator.vibrate(42);
        return;
      }
      if (iosHapticLabel) {
        iosHapticLabel.click();
      }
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
  if (histPlateBtn) {
    histPlateBtn.addEventListener("click", () => {
      haptic();
      openModal("HIST");
    });
  }
  grBadgeBtn.addEventListener("click", () => {
    haptic();
    openModal("HIST");
  });
  bottomBrandBtn.addEventListener("click", () => {
    haptic();
    openModal("INFO");
  });
  modalCloseBtn.addEventListener("click", closeModal);
  modalBackdrop.addEventListener("click", (e) => {
    if (e.target === modalBackdrop) closeModal();
  });

  document.querySelectorAll(".m-tab").forEach((tab) => {
    tab.addEventListener("click", () => {
      haptic();
      activeModalTab = tab.dataset.tab;
      updateModalTabs();
      renderModalContent();
    });
  });

  function updateModalTabs() {
    const isAdmin = activeModalTab === "ADMIN";
    document.querySelectorAll(".m-tab").forEach((t) => {
      t.classList.toggle("active", t.dataset.tab === activeModalTab);
    });
    if (modalTabs) {
      modalTabs.classList.toggle("hidden", isAdmin);
    }
    if (modalTitle) {
      modalTitle.textContent = isAdmin ? "GR14A • PAINEL DE INSTALAÇÕES" : "GR14A";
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
    const maxDec = mode === "rate" ? 4 : 2;
    let intPart = (hasComma ? cleaned.slice(0, commaIdx) : cleaned).replace(/^0+(?=\d)/, "");
    let decPart = hasComma ? cleaned.slice(commaIdx + 1).replace(/,/g, "").slice(0, maxDec) : "";
    if (!intPart && hasComma) intPart = "0";
    const fmtInt = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
    return hasComma ? `${fmtInt},${decPart}` : fmtInt;
  }

  function formatRateFlexible(v) {
    if (!Number.isFinite(v)) return "0,00";
    const rounded = Math.round(v * 10000) / 10000;
    const fixed4 = Math.abs(rounded).toFixed(4);
    const trimmedDec = fixed4.split(".")[1].replace(/0+$/, "");
    const places = Math.max(2, trimmedDec.length);
    return engine.formatNumber(rounded, places);
  }

  function formatPtBrCommit(rawStr, mode) {
    const s = String(rawStr == null ? "" : rawStr).trim();
    if (mode === "pin") {
      return s.replace(/\D/g, "").slice(0, 8);
    }
    if (!s) {
      if (mode === "int") return "1";
      if (mode === "brl" || mode === "pct" || mode === "rate") return "0,00";
      return "";
    }
    const v = parseNum(s);
    if (!Number.isFinite(v)) {
      if (mode === "int") return "1";
      if (mode === "brl" || mode === "pct" || mode === "rate") return "0,00";
      return "";
    }
    if (mode === "int") {
      return String(Math.max(1, Math.round(v)));
    }
    if (mode === "rate") {
      return formatRateFlexible(v);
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
      if (mode === "brl" || mode === "pct" || mode === "rate" || mode === "int") {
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
      if (mode === "brl" || mode === "pct" || mode === "rate" || mode === "int") {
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
        } else if (mode === "rate") {
          inp.value = formatPtBrCommit(String(Math.round(val * 10000) / 10000).replace(".", ","), mode);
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
  // Anonymous Device Telemetry & Owner Analytics Panel (Supabase RPC)
  // ===========================================================================
  const SUPABASE_RPC_BASE = "https://zczetgwgcmwdaiwvwnep.supabase.co/rest/v1/rpc/";
  const SUPABASE_PUB_KEY = "sb_publishable_FnoTfGLO75J652fLQUpYrQ_-tlzXnlD";
  const DEVICE_UUID_KEY = "gr14a_device_uuid_v1";
  const APP_RELEASE_VERSION = "3.1.0";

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
          <button id="adminBackBtn" type="button" class="m-tab">Voltar</button>
          <span style="font-size:0.72rem; color:#94a3b8;">Acesso exclusivo do proprietário</span>
        </div>
        <div class="admin-pin-box">
          <div class="admin-pin-title">Digite seu PIN Administrativo</div>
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
      rowsHtml = `<tr><td colspan="5" class="admin-empty-td">Nenhuma instalação registrada ainda. Assim que os clientes abrirem o app atualizado, aparecerão aqui em tempo real.</td></tr>`;
    } else {
      devices.forEach((d) => {
        rowsHtml += `
          <tr>
            <td>${formatPlatformBadge(d.platform)}</td>
            <td class="admin-dev-lbl">${escHtml(d.device_label || "Aparelho")}</td>
            <td>${escHtml(d.installed_br || "—")}</td>
            <td>${escHtml(d.last_seen_br || "—")}</td>
            <td style="text-align:center;"><strong>${Number(d.sessions_count) || 1}</strong></td>
          </tr>
        `;
      });
    }

    modalBody.innerHTML = `
      <div class="admin-top-row">
        <button id="adminBackBtn" type="button" class="m-tab">Voltar</button>
        <div style="display:flex; gap:6px; align-items:center;">
          <button id="adminToggleChangePinBtn" type="button" class="m-tab">${adminPinChangeOpen ? "Cancelar" : "Alterar PIN"}</button>
          <button id="adminRefreshBtn" type="button" class="m-btn">${adminLoading ? "Atualizando..." : "Atualizar"}</button>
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
              <th style="text-align:center;">Acessos</th>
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
            <button id="mClearHist" class="m-tab" type="button">Limpar Histórico</button>
            <button id="mWaHist" class="m-btn wa" type="button">Enviar Histórico no WhatsApp</button>
          </div>
        `;
      }

      modalBody.innerHTML = `
        <div class="market-strip">
          <div id="mktUsdCard" class="market-pill" title="Toque para enviar o valor do Dólar para o visor">
            <div class="market-pill-left">
              <span class="market-pill-title">DÓLAR COMERCIAL</span>
              <span id="mktUsdMeta" class="market-pill-meta">Banco Central</span>
            </div>
            <div id="mktUsdVal" class="market-pill-val">—</div>
          </div>
          <div id="mktIpcaCard" class="market-pill" title="Toque para enviar o IPCA 12m para o visor">
            <div class="market-pill-left">
              <span class="market-pill-title">INFLAÇÃO IPCA (12M)</span>
              <span id="mktIpcaMeta" class="market-pill-meta">Banco Central</span>
            </div>
            <div id="mktIpcaVal" class="market-pill-val">—</div>
          </div>
          <button id="mktRefreshBtn" class="market-refresh-btn" type="button" title="Atualizar Dólar e IPCA agora" aria-label="Atualizar">
            <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M21 12a9 9 0 1 1-2.64-6.36" />
              <path d="M21 3v6h-6" />
            </svg>
          </button>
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
        engine.algWaitingRight = false;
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
        engine.algWaitingRight = false;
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
            engine.algWaitingRight = false;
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
          <span>PV:</span><input id="mPv" class="m-input" type="text" readonly inputmode="none" data-numfmt="brl" value="${engine.formatNumber(pvVal, 2)}" />
          <span>i%:</span><input id="mRate" class="m-input" style="width:74px" type="text" readonly inputmode="none" data-numfmt="rate" value="${formatRateFlexible(iVal)}" />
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
        <div class="m-row" style="margin-bottom:8px; gap:6px;">
          <span style="font-size:0.74rem; color:#d1d5db; font-weight:600;">Nome na base:</span>
          <input id="mCustomNameInp" class="m-input m-name-input" type="text" maxlength="26" placeholder="Padrão: GR14A - GRAMINHO" value="${escHtml(customNameplate)}" autocomplete="off" />
          <button id="mSaveNameBtn" type="button" class="m-btn">Salvar Nome</button>
          ${customNameplate ? `<button id="mResetNameBtn" type="button" class="m-tab">Padrão</button>` : ""}
        </div>
        <div class="m-row" style="margin-bottom:10px; gap:6px;">
          <button id="mToggleHaptic" type="button" class="m-btn">${hapticEnabled ? "Retorno Tátil: Ativado" : "Retorno Tátil: Desativado"}</button>
          <button id="mToggleMode" type="button" class="m-tab">Modo: ${engine.mode === "ALG" ? "Padrão (ALG)" : "HP 12C (RPN)"}</button>
          <button id="mToggleSep" type="button" class="m-tab">Separador: ${engine.commaDecimal ? "Brasil (1.000,00)" : "EUA (1,000.00)"}</button>
        </div>
        <div style="font-size:0.74rem; line-height:1.45; color:#d1d5db;">
          • <strong>Casas decimais:</strong> toque <strong style="color:#c084fc">f</strong> + número (<code>0</code> a <code>9</code>). Ex: <code>f</code> <code>2</code> = 2 casas.<br/>
          • <strong>Limpar Financeiro / Tudo:</strong> <strong style="color:#c084fc">f</strong> + <code>FIN</code> (em x⇄y) ou <strong style="color:#c084fc">f</strong> + <code>REG</code> (em CLx).<br/>
          • <strong>Alternar RPN / Algébrico:</strong> tecla <code>R/S</code> • <strong>Personalizar nome:</strong> toque no nome gravado no rodapé da calculadora.
        </div>
        <div style="margin-top:8px; padding-top:8px; border-top:1px solid rgba(168,85,247,0.2); display:flex; align-items:center; justify-content:space-between; gap:10px; flex-wrap:wrap; font-size:0.65rem; color:#9ca3af;">
          <span style="flex:1 1 280px;">
            <strong>GR14A — Graminho (v3.1.2)</strong> • Software financeiro independente com marca, identidade visual e código-fonte próprios desenvolvidos por Graminho, sem qualquer vínculo, afiliação ou endosso de terceiros. Seus cálculos ficam salvos exclusivamente no seu aparelho.
          </span>
          <button id="mOpenAdminBtn" type="button" class="m-tab admin-entry-btn" title="Painel exclusivo do proprietário">Painel de Instalações</button>
        </div>
      `;

      const nameInp = document.getElementById("mCustomNameInp");
      const saveCustomName = () => {
        haptic();
        customNameplate = String(nameInp.value || "").trim().slice(0, 26);
        try {
          if (customNameplate) {
            localStorage.setItem(CUSTOM_NAME_KEY, customNameplate);
          } else {
            localStorage.removeItem(CUSTOM_NAME_KEY);
          }
        } catch (_) {}
        nameInp.blur();
        applyBottomNameplate();
        renderModalContent();
      };

      document.getElementById("mSaveNameBtn").addEventListener("click", saveCustomName);
      nameInp.addEventListener("keydown", (ev) => {
        if (ev.key === "Enter") {
          ev.preventDefault();
          saveCustomName();
        }
      });

      const resetNameBtn = document.getElementById("mResetNameBtn");
      if (resetNameBtn) {
        resetNameBtn.addEventListener("click", () => {
          haptic();
          customNameplate = "";
          try {
            localStorage.removeItem(CUSTOM_NAME_KEY);
          } catch (_) {}
          applyBottomNameplate();
          renderModalContent();
        });
      }

      document.getElementById("mToggleHaptic").addEventListener("click", () => {
        hapticEnabled = !hapticEnabled;
        try {
          localStorage.setItem(HAPTIC_PREF_KEY, hapticEnabled ? "1" : "0");
        } catch (_) {}
        if (hapticEnabled) {
          haptic();
        }
        renderModalContent();
      });

      document.getElementById("mToggleMode").addEventListener("click", () => {
        haptic();
        engine.toggleMode();
        render();
        renderModalContent();
      });
      document.getElementById("mToggleSep").addEventListener("click", () => {
        haptic();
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
  const LOCAL_APK_VERSION_CODE = 24;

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
      gatePrimaryBtn.textContent = "Baixar Nova Versão (APK)";
      gatePrimaryBtn.onclick = () => openExternalLink(apkUrl);
      gateOverlay.classList.remove("hidden");
      return;
    }

    // 2. Check optional APK update banner
    if (isNativeApk && remoteVer > localVer && updatePill) {
      updatePill.textContent = `Atualização GR14A ${ctrl.versionName || ""} disponível — Baixar`;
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
      navigator.serviceWorker
        .register("./sw.js", { updateViaCache: "none" })
        .then((reg) => {
          if (reg && typeof reg.update === "function") {
            reg.update().catch(() => {});
          }
        })
        .catch(() => {});
    }
  }

  render();
  refreshMarketIndicators(false);
  checkRemoteControl();

  // ===========================================================================
  // Exclusive PWA Install Gate on Web Link (Supports WebAPK, iOS & Home Shortcuts)
  // ===========================================================================
  const PWA_UNLOCK_KEY = "gr14a_pwa_unlocked_v1";

  function isRunningInstalledPwa() {
    const qs = window.location.search || "";
    const launchedFromShortcut =
      qs.includes("atalho=1") && sessionStorage.getItem("gr14a_gate_showing") !== "1";
    if (qs.includes("pwa=1") || launchedFromShortcut) {
      try {
        sessionStorage.setItem("gr14a_pwa_session", "1");
        localStorage.setItem(PWA_UNLOCK_KEY, "1");
      } catch (_) {}
      return true;
    }
    try {
      if (sessionStorage.getItem("gr14a_pwa_session") === "1") return true;
      if (localStorage.getItem(PWA_UNLOCK_KEY) === "1") return true;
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
      try {
        sessionStorage.removeItem("gr14a_gate_showing");
      } catch (_) {}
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
    // Set ?atalho=1 in address bar so if the browser creates a Home Screen Shortcut ("Criar atalho"),
    // tapping that icon on the phone's home screen opens a new tab with ?atalho=1 and launches the calculator!
    try {
      sessionStorage.setItem("gr14a_gate_showing", "1");
      if (!forceInstallPreview && window.history && typeof window.history.replaceState === "function") {
        window.history.replaceState(null, "", "./?atalho=1");
      }
    } catch (_) {}

    chassis.classList.add("hidden");
    pwaGate.classList.remove("hidden");

    const inAppWarn = document.getElementById("pwaInAppWarn");
    const promptBox = document.getElementById("pwaPromptActions");
    const installBtn = document.getElementById("pwaInstallBtn");
    const directApkBtn = document.getElementById("pwaDirectApkBtn");
    const fallbackHint = document.getElementById("pwaFallbackHint");
    const unlockNowBtn = document.getElementById("pwaUnlockNowBtn");
    const copyUrlBtn = document.getElementById("pwaCopyUrlBtn");
    const iosSteps = document.getElementById("pwaIosSteps");
    const genericSteps = document.getElementById("pwaGenericSteps");
    const installedMsg = document.getElementById("pwaInstalledMsg");

    const ua = navigator.userAgent || "";
    const isIos =
      /iPad|iPhone|iPod/.test(ua) ||
      (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    const isAndroid = /Android/i.test(ua);
    const isInApp = /FBAN|FBAV|Instagram|WhatsApp|Line|wv/i.test(ua);

    if (directApkBtn && isAndroid) {
      directApkBtn.classList.remove("hidden");
    }

    const directOpenLinkBtn = document.getElementById("pwaDirectOpenLinkBtn");

    const unlockAndOpenForever = () => {
      try {
        localStorage.setItem(PWA_UNLOCK_KEY, "1");
        sessionStorage.setItem("gr14a_pwa_session", "1");
      } catch (_) {}
      openCalculatorApp();
    };

    if (unlockNowBtn) {
      unlockNowBtn.addEventListener("click", unlockAndOpenForever);
    }
    if (directOpenLinkBtn) {
      directOpenLinkBtn.addEventListener("click", unlockAndOpenForever);
    }

    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "hidden") {
        try {
          sessionStorage.removeItem("gr14a_gate_showing");
        } catch (_) {}
      } else if (document.visibilityState === "visible" && !forceInstallPreview) {
        if (isRunningInstalledPwa()) {
          openCalculatorApp();
        }
      }
    });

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
            unlockAndOpenForever();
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
      unlockAndOpenForever();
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
