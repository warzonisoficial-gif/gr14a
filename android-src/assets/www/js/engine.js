/**
 * GR14A — Precision Financial Calculator Engine
 * Complete RPN (X, Y, Z, T + LASTx) & Algebraic modes with full f / g keysets:
 * - TVM: n, i, PV, PMT, FV, 12x, 12÷, BEG/END, compound C mode
 * - Cash Flow: CFo, CFj, Nj, NPV (VPL), IRR (TIR)
 * - Amortization & Simple Interest: AMORT, INT, plus full Price/SAC table
 * - Percentages: %, Δ%, %T
 * - Dates (D.MY / M.DY): ΔDYS (actual & 30/360 days), DATE (future/past date + day of week)
 * - Depreciation: SL, SOYD, DB
 * - Statistics: Σ+, Σ-, x̄, s, x̄w, ŷ,r, x̂,r
 * - Math & Stack: EEX, CHS, yˣ, 1/x, √x, eˣ, LN, n!, FRAC, INTG, RND, R↓, x⇄y, CLx, LSTx
 * - Storage: STO / RCL (0–9, .0–.9, +, -, ×, ÷, and TVM registers)
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.GR14AEngine = factory();
  }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const STORAGE_KEY = "gr14a_classic_state_v2";
  const ALG_MIGRATION_KEY = "gr14a_alg_default_v1";

  function isFiniteNum(v) {
    return typeof v === "number" && Number.isFinite(v);
  }

  function cleanZero(v) {
    if (!isFiniteNum(v)) return v;
    if (Math.abs(v) < 1e-13) return 0;
    // Strip IEEE-754 binary tail noise (e.g. 0.1+0.2 -> 0.3, 2.3*100 -> 230) while keeping 12 sig digits
    if (Math.abs(v) >= 1e-9 && Math.abs(v) < 1e15) {
      return parseFloat(v.toPrecision(12));
    }
    return v;
  }

  class CalculatorEngine {
    constructor() {
      this.resetAll();
    }

    resetAll() {
      this.mode = "ALG"; // 'ALG' (standard calculator default) | 'RPN' (classic HP 12C)
      this.X = 0;
      this.Y = 0;
      this.Z = 0;
      this.T = 0;
      this.lastX = 0;
      this.stackLift = false;

      // Entry state
      this.entryBuffer = null; // mantissa string while typing
      this.expBuffer = null; // exponent string when EEX active (e.g. "06" or "-03")
      this.decimals = 2; // 0..9
      this.sciDisplay = false; // f + '.' scientific mode
      this.commaDecimal = true; // true = pt-BR (25,00), false = US (25.00)
      this.beginMode = false; // BEG vs END
      this.dmyMode = true; // true = D.MY (Brazilian default), false = M.DY
      this.compoundOdd = true; // 'C' indicator

      // Modifiers: 'f' | 'g' | null
      this.shift = null;
      // Pending multi-key prefix: 'STO', 'RCL', 'STO.', 'RCL.', 'STO+', 'STO-', 'STO*', 'STO/', 'GTO'
      this.pendingPrefix = null;

      // Algebraic helper state (optional mode)
      this.algLeft = null;
      this.algOp = null;
      this.algWaitingRight = false;

      // TVM registers
      this.tvm = { n: 0, i: 0, PV: 0, PMT: 0, FV: 0 };
      this.tvmJustUsed = false;
      this.amortizedPeriods = 0;

      // Cash Flows
      this.cf0 = 0;
      this.cfHasInit = false;
      this.flows = []; // [{ amount, count }]
      this.cfStepIndex = 0;

      // 20 Storage Registers (0..9 and .0...9 -> indices 0..19)
      // Statistical registers map to R1..R6 (indices 1..6):
      // R1 = n, R2 = Σx, R3 = Σx², R4 = Σy, R5 = Σy², R6 = Σxy
      this.mem = new Array(20).fill(0);
      if (!Array.isArray(this.history)) {
        this.history = [];
      }

      this.error = null;
      this.dateDisplay = null;
    }

    finishAlgStandalone() {
      if (this.mode === "ALG") {
        this.algOp = null;
        this.algLeft = null;
        this.algWaitingRight = true;
      }
      this.stackLift = true;
    }

    addHistory(expr, val, tag = "") {
      if (!isFiniteNum(val)) return;
      const now = new Date();
      const hh = String(now.getHours()).padStart(2, "0");
      const mm = String(now.getMinutes()).padStart(2, "0");
      this.history.unshift({
        time: `${hh}:${mm}`,
        tag,
        expr,
        value: cleanZero(val),
        formatted: this.formatNumber(val),
      });
      if (this.history.length > 10) {
        this.history.length = 10;
      }
    }

    clearHistory() {
      this.history = [];
      this.saveToLocalStorage();
    }

    clearFinancial() {
      this.tvm = { n: 0, i: 0, PV: 0, PMT: 0, FV: 0 };
      this.tvmJustUsed = false;
      this.amortizedPeriods = 0;
      this.error = null;
      this.clearPrefixes();
    }

    clearStatistics() {
      for (let idx = 1; idx <= 6; idx++) this.mem[idx] = 0;
      this.X = 0;
      this.Y = 0;
      this.Z = 0;
      this.T = 0;
      this.entryBuffer = null;
      this.expBuffer = null;
      this.stackLift = false;
      this.error = null;
      this.clearPrefixes();
    }

    clearAllRegisters() {
      this.tvm = { n: 0, i: 0, PV: 0, PMT: 0, FV: 0 };
      this.tvmJustUsed = false;
      this.amortizedPeriods = 0;
      this.cf0 = 0;
      this.cfHasInit = false;
      this.flows = [];
      this.cfStepIndex = 0;
      this.mem = new Array(20).fill(0);
      this.X = 0;
      this.Y = 0;
      this.Z = 0;
      this.T = 0;
      this.lastX = 0;
      this.entryBuffer = null;
      this.expBuffer = null;
      this.stackLift = false;
      this.algLeft = null;
      this.algOp = null;
      this.algWaitingRight = false;
      this.error = null;
      this.clearPrefixes();
    }

    clearPrefixes() {
      this.shift = null;
      this.pendingPrefix = null;
    }

    serialize() {
      return JSON.stringify({
        mode: this.mode,
        X: this.X,
        Y: this.Y,
        Z: this.Z,
        T: this.T,
        lastX: this.lastX,
        stackLift: this.stackLift,
        decimals: this.decimals,
        sciDisplay: this.sciDisplay,
        commaDecimal: this.commaDecimal,
        beginMode: this.beginMode,
        dmyMode: this.dmyMode,
        compoundOdd: this.compoundOdd,
        tvm: this.tvm,
        amortizedPeriods: this.amortizedPeriods,
        cf0: this.cf0,
        cfHasInit: this.cfHasInit,
        flows: this.flows,
        mem: this.mem,
        history: this.history,
      });
    }

    restore(jsonStr) {
      try {
        if (!jsonStr) return false;
        const d = JSON.parse(jsonStr);
        if (!d || typeof d !== "object") return false;
        this.mode = d.mode === "RPN" ? "RPN" : "ALG";
        this.X = isFiniteNum(d.X) ? d.X : 0;
        this.Y = isFiniteNum(d.Y) ? d.Y : 0;
        this.Z = isFiniteNum(d.Z) ? d.Z : 0;
        this.T = isFiniteNum(d.T) ? d.T : 0;
        this.lastX = isFiniteNum(d.lastX) ? d.lastX : 0;
        this.stackLift = Boolean(d.stackLift);
        this.decimals =
          Number.isInteger(d.decimals) && d.decimals >= 0 && d.decimals <= 9
            ? d.decimals
            : 2;
        this.sciDisplay = Boolean(d.sciDisplay);
        this.commaDecimal = d.commaDecimal !== undefined ? Boolean(d.commaDecimal) : true;
        this.beginMode = Boolean(d.beginMode);
        this.dmyMode = d.dmyMode !== undefined ? Boolean(d.dmyMode) : true;
        this.compoundOdd = d.compoundOdd !== undefined ? Boolean(d.compoundOdd) : true;
        if (d.tvm && typeof d.tvm === "object") {
          for (const k of ["n", "i", "PV", "PMT", "FV"]) {
            this.tvm[k] = isFiniteNum(d.tvm[k]) ? d.tvm[k] : 0;
          }
        }
        this.amortizedPeriods = Number.isInteger(d.amortizedPeriods) ? d.amortizedPeriods : 0;
        this.cf0 = isFiniteNum(d.cf0) ? d.cf0 : 0;
        this.cfHasInit = Boolean(d.cfHasInit);
        if (Array.isArray(d.flows)) {
          this.flows = d.flows
            .filter((f) => f && isFiniteNum(f.amount))
            .map((f) => ({ amount: f.amount, count: Math.max(1, Math.round(f.count || 1)) }));
        }
        if (Array.isArray(d.mem) && d.mem.length === 20) {
          this.mem = d.mem.map((v) => (isFiniteNum(v) ? v : 0));
        }
        if (Array.isArray(d.history)) {
          this.history = d.history
            .filter((h) => h && typeof h.expr === "string" && isFiniteNum(h.value))
            .slice(0, 10);
        }
        return true;
      } catch (_) {
        return false;
      }
    }

    saveToLocalStorage() {
      try {
        if (typeof localStorage !== "undefined") {
          localStorage.setItem(STORAGE_KEY, this.serialize());
        }
      } catch (_) {}
    }

    loadFromLocalStorage() {
      try {
        if (typeof localStorage !== "undefined") {
          const ok = this.restore(localStorage.getItem(STORAGE_KEY));
          if (localStorage.getItem(ALG_MIGRATION_KEY) !== "1") {
            this.mode = "ALG";
            this.algLeft = null;
            this.algOp = null;
            this.algWaitingRight = false;
            localStorage.setItem(ALG_MIGRATION_KEY, "1");
            this.saveToLocalStorage();
          }
          return ok;
        }
      } catch (_) {}
      return false;
    }

    // =========================================================================
    // Classic LCD Formatting
    // =========================================================================
    get seps() {
      return this.commaDecimal
        ? { dec: ",", grp: "." }
        : { dec: ".", grp: "," };
    }

    formatNumber(val, customDecimals) {
      if (!isFiniteNum(val)) return "Error 0";
      const { dec, grp } = this.seps;
      const places = customDecimals !== undefined ? customDecimals : this.decimals;
      const v = cleanZero(val);
      const abs = Math.abs(v);

      if (
        this.sciDisplay ||
        abs >= 1e10 ||
        (abs > 0 && abs < Math.pow(10, -Math.max(places, 6)) && abs < 1e-6)
      ) {
        const expStr = v.toExponential(Math.min(places, 6));
        const [mant, expPart] = expStr.split("e");
        const expNum = parseInt(expPart, 10);
        const expSign = expNum < 0 ? "-" : " ";
        const expDigits = String(Math.abs(expNum)).padStart(2, "0");
        return `${mant.replace(".", dec)} ${expSign}${expDigits}`;
      }

      const fixed = abs.toFixed(places);
      const parts = fixed.split(".");
      const intPart = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, grp);
      const sign = v < 0 ? "-" : "";
      return parts.length > 1 ? `${sign}${intPart}${dec}${parts[1]}` : `${sign}${intPart}`;
    }

    getDisplayText() {
      if (this.error) return this.error;
      if (this.dateDisplay && this.entryBuffer === null) {
        return this.dateDisplay;
      }
      const { dec, grp } = this.seps;

      if (this.entryBuffer !== null) {
        const neg = this.entryBuffer.startsWith("-");
        const raw = neg ? this.entryBuffer.slice(1) : this.entryBuffer;
        const parts = raw.split(".");
        const intPart = (parts[0] || "0").replace(/\B(?=(\d{3})+(?!\d))/g, grp);
        const sign = neg ? "-" : "";
        let mantissa = parts.length > 1 ? `${sign}${intPart}${dec}${parts[1]}` : `${sign}${intPart}`;
        if (this.expBuffer !== null) {
          const eNeg = this.expBuffer.startsWith("-");
          const eDigits = (eNeg ? this.expBuffer.slice(1) : this.expBuffer).padEnd(2, " ");
          mantissa += ` ${eNeg ? "-" : " "}${eDigits}`;
        }
        return mantissa;
      }

      return this.formatNumber(this.X);
    }

    // =========================================================================
    // Stack & Entry Management
    // =========================================================================
    liftStack() {
      this.T = this.Z;
      this.Z = this.Y;
      this.Y = this.X;
    }

    parseLiveEntry() {
      if (this.entryBuffer === null) return this.X;
      const base = parseFloat(this.entryBuffer);
      if (!isFiniteNum(base)) return 0;
      if (this.expBuffer !== null) {
        const expVal = parseInt(this.expBuffer, 10);
        if (Number.isFinite(expVal)) {
          return base * Math.pow(10, expVal);
        }
      }
      return base;
    }

    commitEntry() {
      if (this.entryBuffer !== null) {
        this.X = cleanZero(this.parseLiveEntry());
        this.entryBuffer = null;
        this.expBuffer = null;
      }
    }

    toggleDecimalStyle() {
      this.commaDecimal = !this.commaDecimal;
      this.clearPrefixes();
    }

    toggleMode() {
      this.commitEntry();
      this.error = null;
      this.clearPrefixes();
      this.mode = this.mode === "RPN" ? "ALG" : "RPN";
      this.algLeft = null;
      this.algOp = null;
      this.algWaitingRight = false;
      this.stackLift = true;
    }

    // =========================================================================
    // Main Key Press Handler (takes physical key ID from 10x4 layout)
    // =========================================================================
    pressPhysicalKey(keyId) {
      // Clear transient date display formatting on any subsequent interaction
      if (keyId !== "F" && keyId !== "G") {
        this.dateDisplay = null;
      }
      // If error is displayed, any key clears error first; ON/CLx just clears error
      if (this.error) {
        this.error = null;
        if (keyId === "ON" || keyId === "CLX") {
          this.saveToLocalStorage();
          return;
        }
      }

      // Direct f / g shift keys
      if (keyId === "F") {
        this.shift = this.shift === "f" ? null : "f";
        return;
      }
      if (keyId === "G") {
        this.shift = this.shift === "g" ? null : "g";
        return;
      }

      // Handle ON combos (e.g. pendingPrefix === 'ON')
      if (this.pendingPrefix === "ON") {
        this.pendingPrefix = null;
        if (keyId === "DOT") {
          this.toggleDecimalStyle();
          this.saveToLocalStorage();
          return;
        }
      }

      // Handle STO / RCL / GTO multi-key sequences (when no f/g pressed)
      if (this.pendingPrefix && !this.shift) {
        if (this.handlePendingPrefixKey(keyId)) {
          this.saveToLocalStorage();
          return;
        }
      }

      const activeShift = this.shift;
      this.shift = null;

      if (activeShift === "f") {
        this.dispatchF(keyId);
      } else if (activeShift === "g") {
        this.dispatchG(keyId);
      } else {
        this.dispatchPrimary(keyId);
      }

      this.saveToLocalStorage();
    }

    // =========================================================================
    // Pending Prefix Handler (STO, RCL, GTO)
    // =========================================================================
    handlePendingPrefixKey(keyId) {
      const p = this.pendingPrefix;

      if (p === "GTO") {
        this.pendingPrefix = null;
        return true;
      }

      // STO + EEX toggles odd-period compound mode 'C' (authentic HP 12C shortcut)
      if (p === "STO" && keyId === "EEX") {
        this.pendingPrefix = null;
        this.compoundOdd = !this.compoundOdd;
        return true;
      }

      // STO + arithmetic operator (+, -, *, /)
      if (p === "STO" && ["ADD", "SUB", "MUL", "DIV"].includes(keyId)) {
        const map = { ADD: "STO+", SUB: "STO-", MUL: "STO*", DIV: "STO/" };
        this.pendingPrefix = map[keyId];
        return true;
      }

      // '.' switches to upper registers .0 to .9 (indices 10..19)
      if (keyId === "DOT" && !p.endsWith(".")) {
        this.pendingPrefix = p + ".";
        return true;
      }

      // Digits 0..9 complete STO / RCL
      if (/^D[0-9]$/.test(keyId)) {
        const d = parseInt(keyId.slice(1), 10);
        const isUpper = p.endsWith(".");
        const baseCmd = isUpper ? p.slice(0, -1) : p;
        const regIdx = isUpper ? 10 + d : d;
        this.pendingPrefix = null;
        this.commitEntry();

        if (baseCmd === "STO") {
          this.mem[regIdx] = this.X;
          this.stackLift = true;
        } else if (baseCmd === "STO+") {
          this.mem[regIdx] = cleanZero(this.mem[regIdx] + this.X);
          this.stackLift = true;
        } else if (baseCmd === "STO-") {
          this.mem[regIdx] = cleanZero(this.mem[regIdx] - this.X);
          this.stackLift = true;
        } else if (baseCmd === "STO*") {
          this.mem[regIdx] = cleanZero(this.mem[regIdx] * this.X);
          this.stackLift = true;
        } else if (baseCmd === "STO/") {
          if (this.X === 0) {
            this.error = "Error 0";
          } else {
            this.mem[regIdx] = cleanZero(this.mem[regIdx] / this.X);
          }
          this.stackLift = true;
        } else if (baseCmd === "RCL") {
          if (this.mode === "RPN" && this.stackLift) this.liftStack();
          this.X = this.mem[regIdx];
          this.stackLift = true;
          this.tvmJustUsed = false;
          this.algWaitingRight = false;
        }
        return true;
      }

      // STO or RCL + TVM keys (n, i, PV, PMT, FV)
      if (["N", "I", "PV", "PMT", "FV"].includes(keyId)) {
        const tvmMap = { N: "n", I: "i", PV: "PV", PMT: "PMT", FV: "FV" };
        const tk = tvmMap[keyId];
        this.pendingPrefix = null;
        this.commitEntry();
        if (p === "STO") {
          this.tvm[tk] = this.X;
          this.stackLift = true;
        } else if (p === "RCL") {
          if (this.mode === "RPN" && this.stackLift) this.liftStack();
          this.X = this.tvm[tk];
          this.stackLift = true;
          this.tvmJustUsed = false;
          this.algWaitingRight = false;
        }
        return true;
      }

      this.pendingPrefix = null;
      return false;
    }

    // =========================================================================
    // Primary Unshifted Keys
    // =========================================================================
    dispatchPrimary(keyId) {
      // Digits D0..D9 and DOT
      if (/^D[0-9]$/.test(keyId)) {
        this.inputDigit(keyId.slice(1));
        return;
      }
      if (keyId === "DOT") {
        this.inputDigit(".");
        return;
      }

      switch (keyId) {
        case "ON":
          this.pendingPrefix = "ON";
          break;

        case "EEX":
          this.tvmJustUsed = false;
          if (this.entryBuffer === null) {
            if (this.mode === "RPN" && this.stackLift) this.liftStack();
            this.entryBuffer = "1";
          }
          if (this.expBuffer === null) {
            this.expBuffer = "";
          }
          this.X = this.parseLiveEntry();
          break;

        case "CHS":
          this.handleCHS();
          break;

        case "CLX":
          this.entryBuffer = null;
          this.expBuffer = null;
          this.X = 0;
          this.stackLift = false;
          this.tvmJustUsed = false;
          if (this.mode === "ALG") {
            this.algLeft = null;
            this.algOp = null;
            this.algWaitingRight = false;
          }
          break;

        case "ENTER":
          this.tvmJustUsed = false;
          if (this.mode === "RPN") {
            this.commitEntry();
            this.liftStack();
            this.stackLift = false;
          } else {
            this.handleAlgEquals();
          }
          break;

        case "ADD":
        case "SUB":
        case "MUL":
        case "DIV":
        case "POW": {
          const opMap = { ADD: "+", SUB: "-", MUL: "*", DIV: "/", POW: "POW" };
          this.tvmJustUsed = false;
          if (this.mode === "RPN") {
            this.handleRpnBinary(opMap[keyId]);
          } else {
            this.handleAlgOperator(opMap[keyId]);
          }
          break;
        }

        case "INV":
          this.tvmJustUsed = false;
          this.commitEntry();
          if (this.X === 0) {
            this.error = "Error 0";
            return;
          }
          this.lastX = this.X;
          this.X = cleanZero(1 / this.X);
          this.addHistory(`1 ÷ ${this.formatNumber(this.lastX)}`, this.X, "MAT");
          this.stackLift = true;
          this.algWaitingRight = false;
          break;

        case "PCT":
        case "DELTA_PCT":
        case "PCT_TOTAL":
          this.tvmJustUsed = false;
          this.handlePercentage(keyId);
          break;

        case "SWAP":
          this.tvmJustUsed = false;
          this.commitEntry();
          {
            const tmp = this.X;
            this.X = this.Y;
            this.Y = tmp;
            this.stackLift = true;
          }
          break;

        case "ROLL":
          this.tvmJustUsed = false;
          this.commitEntry();
          {
            const oldX = this.X;
            this.X = this.Y;
            this.Y = this.Z;
            this.Z = this.T;
            this.T = oldX;
            this.stackLift = true;
          }
          break;

        case "STO":
          this.pendingPrefix = "STO";
          break;

        case "RCL":
          this.pendingPrefix = "RCL";
          break;

        case "N":
        case "I":
        case "PV":
        case "PMT":
        case "FV": {
          const map = { N: "n", I: "i", PV: "PV", PMT: "PMT", FV: "FV" };
          this.handleTVMKey(map[keyId]);
          break;
        }

        case "SIGMA_PLUS":
          this.tvmJustUsed = false;
          this.handleSigma(1);
          break;

        case "RS":
          // Toggle RPN / ALG mode cleanly for user convenience!
          this.toggleMode();
          break;

        case "SST":
          // Cycle preview of cash flow entries forward
          this.commitEntry();
          if (this.flows.length > 0) {
            this.cfStepIndex = (this.cfStepIndex % this.flows.length) + 1;
            this.X = this.flows[this.cfStepIndex - 1].amount;
            this.finishAlgStandalone();
          }
          break;
      }
    }

    // =========================================================================
    // Orange 'f' Shifted Keys
    // =========================================================================
    dispatchF(keyId) {
      // f + 0..9 sets fixed decimal display places
      if (/^D[0-9]$/.test(keyId)) {
        this.commitEntry();
        this.decimals = parseInt(keyId.slice(1), 10);
        this.sciDisplay = false;
        this.stackLift = true;
        return;
      }
      if (keyId === "DOT") {
        this.commitEntry();
        this.sciDisplay = true;
        this.stackLift = true;
        return;
      }

      switch (keyId) {
        case "N": // AMORT
          this.tvmJustUsed = false;
          this.commitEntry();
          this.handleAmortKey();
          break;

        case "I": // INT (Simple Interest: 360-day in X, 365-day in R↓)
          this.tvmJustUsed = false;
          this.commitEntry();
          this.handleSimpleInterest();
          break;

        case "PV": // NPV
          this.tvmJustUsed = false;
          this.commitEntry();
          this.handleNPV();
          break;

        case "PMT": // RND
          this.tvmJustUsed = false;
          this.commitEntry();
          this.lastX = this.X;
          this.X = cleanZero(parseFloat(this.X.toFixed(this.decimals)));
          this.stackLift = true;
          this.algWaitingRight = false;
          break;

        case "FV": // IRR
          this.tvmJustUsed = false;
          this.commitEntry();
          this.handleIRR();
          break;

        case "POW": // Effective monthly from annual (a.a. -> a.m.)
          this.tvmJustUsed = false;
          this.commitEntry();
          if (this.X <= -100) {
            this.error = "Error 5";
            return;
          }
          this.lastX = this.X;
          this.X = cleanZero((Math.pow(1 + this.X / 100, 1 / 12) - 1) * 100);
          this.addHistory(`Taxa a.a. → a.m. (${this.formatNumber(this.lastX)}%)`, this.X, "TAXA");
          this.finishAlgStandalone();
          break;

        case "INV": // Effective annual from monthly (a.m. -> a.a.)
          this.tvmJustUsed = false;
          this.commitEntry();
          if (this.X <= -100) {
            this.error = "Error 5";
            return;
          }
          this.lastX = this.X;
          this.X = cleanZero((Math.pow(1 + this.X / 100, 12) - 1) * 100);
          this.addHistory(`Taxa a.m. → a.a. (${this.formatNumber(this.lastX)}%)`, this.X, "TAXA");
          this.finishAlgStandalone();
          break;

        case "PCT_TOTAL": // SL (Straight-Line Depreciation)
          this.tvmJustUsed = false;
          this.commitEntry();
          this.handleDepreciation("SL");
          break;

        case "DELTA_PCT": // SOYD (Sum-of-the-Years-Digits Depreciation)
          this.tvmJustUsed = false;
          this.commitEntry();
          this.handleDepreciation("SOYD");
          break;

        case "PCT": // DB (Declining-Balance Depreciation)
          this.tvmJustUsed = false;
          this.commitEntry();
          this.handleDepreciation("DB");
          break;

        case "SST": // CLEAR Σ
          this.clearStatistics();
          break;

        case "ROLL": // CLEAR PRGM
          this.clearPrefixes();
          break;

        case "SWAP": // CLEAR FIN
          this.clearFinancial();
          break;

        case "CLX": // CLEAR REG
          this.clearAllRegisters();
          break;

        case "ENTER": // CLEAR PREFIX
          this.clearPrefixes();
          break;
      }
    }

    // =========================================================================
    // Blue 'g' Shifted Keys
    // =========================================================================
    dispatchG(keyId) {
      switch (keyId) {
        case "N": // 12×
          this.commitEntry();
          this.lastX = this.X;
          this.X = cleanZero(this.X * 12);
          this.tvm.n = this.X;
          this.tvmJustUsed = true;
          this.finishAlgStandalone();
          break;

        case "I": // 12÷
          this.commitEntry();
          this.lastX = this.X;
          this.X = cleanZero(this.X / 12);
          this.tvm.i = this.X;
          this.tvmJustUsed = true;
          this.finishAlgStandalone();
          break;

        case "PV": // CFo
          this.tvmJustUsed = false;
          this.commitEntry();
          this.cf0 = this.X;
          this.cfHasInit = true;
          this.flows = [];
          this.cfStepIndex = 0;
          this.mem[0] = this.X;
          this.finishAlgStandalone();
          break;

        case "PMT": // CFj
          this.tvmJustUsed = false;
          this.commitEntry();
          if (!this.cfHasInit) {
            this.cf0 = 0;
            this.cfHasInit = true;
          }
          this.flows.push({ amount: this.X, count: 1 });
          this.cfStepIndex = this.flows.length;
          this.finishAlgStandalone();
          break;

        case "SST": // BST (step backward through cash flow entries)
          this.commitEntry();
          if (this.flows.length > 0) {
            this.cfStepIndex =
              this.cfStepIndex <= 1 ? this.flows.length : this.cfStepIndex - 1;
            this.X = this.flows[this.cfStepIndex - 1].amount;
            this.finishAlgStandalone();
          }
          break;

        case "FV": // Nj
          this.tvmJustUsed = false;
          this.commitEntry();
          this.handleNj();
          break;

        case "CHS": // DATE (add X days to date in Y)
          this.tvmJustUsed = false;
          this.commitEntry();
          this.handleDateAdd();
          break;

        case "D7": // BEG
          this.beginMode = true;
          this.tvmJustUsed = true;
          break;

        case "D8": // END
          this.beginMode = false;
          this.tvmJustUsed = true;
          break;

        case "D9": // MEM (opens quick summary or shows available registers = 20)
          break;

        case "POW": // √x
          this.tvmJustUsed = false;
          this.commitEntry();
          if (this.X < 0) {
            this.error = "Error 0";
            return;
          }
          this.lastX = this.X;
          this.X = cleanZero(Math.sqrt(this.X));
          this.addHistory(`√(${this.formatNumber(this.lastX)})`, this.X, "MAT");
          this.stackLift = true;
          this.algWaitingRight = false;
          break;

        case "INV": // eˣ
          this.tvmJustUsed = false;
          this.commitEntry();
          this.lastX = this.X;
          this.X = cleanZero(Math.exp(this.X));
          this.addHistory(`e^(${this.formatNumber(this.lastX)})`, this.X, "MAT");
          this.stackLift = true;
          this.algWaitingRight = false;
          break;

        case "PCT_TOTAL": // LN
          this.tvmJustUsed = false;
          this.commitEntry();
          if (this.X <= 0) {
            this.error = "Error 0";
            return;
          }
          this.lastX = this.X;
          this.X = cleanZero(Math.log(this.X));
          this.addHistory(`LN(${this.formatNumber(this.lastX)})`, this.X, "MAT");
          this.stackLift = true;
          this.algWaitingRight = false;
          break;

        case "DELTA_PCT": // FRAC
          this.tvmJustUsed = false;
          this.commitEntry();
          this.lastX = this.X;
          this.X = cleanZero(this.X - Math.trunc(this.X));
          this.stackLift = true;
          this.algWaitingRight = false;
          break;

        case "PCT": // INTG
          this.tvmJustUsed = false;
          this.commitEntry();
          this.lastX = this.X;
          this.X = cleanZero(Math.trunc(this.X));
          this.stackLift = true;
          this.algWaitingRight = false;
          break;

        case "EEX": // ΔDYS (days between date Y and date X)
          this.tvmJustUsed = false;
          this.commitEntry();
          this.handleDeltaDays();
          break;

        case "D4": // D.MY
          this.dmyMode = true;
          break;

        case "D5": // M.DY
          this.dmyMode = false;
          break;

        case "D6": // x̄w (weighted mean)
          this.tvmJustUsed = false;
          this.handleWeightedMean();
          break;

        case "D1": // x̂,r
          this.tvmJustUsed = false;
          this.commitEntry();
          this.handleLinearEst("X");
          break;

        case "D2": // ŷ,r
          this.tvmJustUsed = false;
          this.commitEntry();
          this.handleLinearEst("Y");
          break;

        case "D3": // n!
          this.tvmJustUsed = false;
          this.commitEntry();
          this.handleFactorial();
          break;

        case "ENTER": // LSTx
          this.tvmJustUsed = false;
          this.commitEntry();
          if (this.mode === "RPN" && this.stackLift) this.liftStack();
          this.X = this.lastX;
          this.stackLift = true;
          this.algWaitingRight = false;
          break;

        case "D0": // x̄ (mean of X and Y)
          this.tvmJustUsed = false;
          this.handleMean();
          break;

        case "DOT": // s (sample standard deviation)
          this.tvmJustUsed = false;
          this.handleStdDev();
          break;

        case "SIGMA_PLUS": // Σ-
          this.tvmJustUsed = false;
          this.handleSigma(-1);
          break;

        case "ROLL": // GTO
          this.pendingPrefix = "GTO";
          break;
      }
    }

    // =========================================================================
    // Digit, EEX & CHS Input
    // =========================================================================
    inputDigit(ch) {
      this.tvmJustUsed = false;
      this.pendingPrefix = null;

      if (this.mode === "ALG" && this.algWaitingRight) {
        this.entryBuffer = null;
        this.expBuffer = null;
        this.algWaitingRight = false;
      }

      if (this.expBuffer !== null) {
        if (ch === ".") return;
        const neg = this.expBuffer.startsWith("-");
        let raw = neg ? this.expBuffer.slice(1) : this.expBuffer;
        if (raw.length >= 2) raw = raw.slice(1) + ch;
        else raw += ch;
        this.expBuffer = (neg ? "-" : "") + raw;
        this.X = this.parseLiveEntry();
        return;
      }

      if (this.entryBuffer === null) {
        if (this.mode === "RPN" && this.stackLift) {
          this.liftStack();
        }
        this.entryBuffer = ch === "." ? "0." : ch;
      } else {
        if (ch === ".") {
          if (this.entryBuffer.includes(".")) return;
          this.entryBuffer += ".";
        } else {
          const digits = this.entryBuffer.replace(/[-.]/g, "");
          if (digits.length >= 10) return;
          if (this.entryBuffer === "0") this.entryBuffer = ch;
          else if (this.entryBuffer === "-0") this.entryBuffer = "-" + ch;
          else this.entryBuffer += ch;
        }
      }
      this.X = this.parseLiveEntry();
    }

    handleCHS() {
      this.tvmJustUsed = false;
      if (this.entryBuffer !== null && this.expBuffer !== null) {
        this.expBuffer = this.expBuffer.startsWith("-")
          ? this.expBuffer.slice(1)
          : "-" + this.expBuffer;
        this.X = this.parseLiveEntry();
      } else if (this.entryBuffer !== null) {
        this.entryBuffer = this.entryBuffer.startsWith("-")
          ? this.entryBuffer.slice(1)
          : "-" + this.entryBuffer;
        this.X = this.parseLiveEntry();
      } else {
        this.X = cleanZero(-this.X);
        this.algWaitingRight = false;
      }
    }

    // =========================================================================
    // Arithmetic, Percentage & Math
    // =========================================================================
    computeBinary(a, b, op) {
      switch (op) {
        case "+": return a + b;
        case "-": return a - b;
        case "*": return a * b;
        case "/": return b === 0 ? NaN : a / b;
        case "POW": return a === 0 && b <= 0 ? NaN : Math.pow(a, b);
        default: return b;
      }
    }

    handleRpnBinary(op) {
      this.commitEntry();
      const left = this.Y;
      const right = this.X;
      const res = this.computeBinary(left, right, op);
      if (!isFiniteNum(res)) {
        this.error = "Error 0";
        return;
      }
      const sym = { "+": "+", "-": "−", "*": "×", "/": "÷", POW: "^" }[op] || op;
      this.lastX = right;
      this.X = cleanZero(res);
      this.Y = this.Z;
      this.Z = this.T;
      this.addHistory(`${this.formatNumber(left)} ${sym} ${this.formatNumber(right)}`, this.X, "RPN");
      this.stackLift = true;
    }

    handleAlgOperator(op) {
      this.commitEntry();
      if (this.algOp !== null && !this.algWaitingRight) {
        const left = this.algLeft;
        const right = this.X;
        const res = this.computeBinary(left, right, this.algOp);
        if (!isFiniteNum(res)) {
          this.error = "Error 0";
          this.algOp = null;
          this.algLeft = null;
          this.algWaitingRight = false;
          return;
        }
        const sym = { "+": "+", "-": "−", "*": "×", "/": "÷", POW: "^" }[this.algOp] || this.algOp;
        this.lastX = right;
        this.X = cleanZero(res);
        this.addHistory(`${this.formatNumber(left)} ${sym} ${this.formatNumber(right)}`, this.X, "ALG");
      }
      this.algLeft = this.X;
      this.algOp = op;
      this.algWaitingRight = true;
    }

    handleAlgEquals() {
      this.commitEntry();
      if (this.algOp === null || this.algLeft === null) {
        this.Y = this.X;
        this.algWaitingRight = true;
        this.stackLift = true;
        return;
      }
      const left = this.algLeft;
      const right = this.X;
      const op = this.algOp;
      const res = this.computeBinary(left, right, op);
      if (!isFiniteNum(res)) {
        this.error = "Error 0";
        this.algOp = null;
        this.algLeft = null;
        this.algWaitingRight = false;
        return;
      }
      const sym = { "+": "+", "-": "−", "*": "×", "/": "÷", POW: "^" }[op] || op;
      this.lastX = right;
      this.X = cleanZero(res);
      this.Y = left;
      this.addHistory(`${this.formatNumber(left)} ${sym} ${this.formatNumber(right)}`, this.X, "ALG");
      this.algOp = null;
      this.algLeft = null;
      this.algWaitingRight = true;
      this.stackLift = true;
    }

    handlePercentage(keyId) {
      this.commitEntry();
      if (this.mode === "ALG" && keyId === "PCT") {
        const rate = this.X;
        this.lastX = rate;
        if (this.algOp === "+" || this.algOp === "-") {
          this.X = cleanZero((this.algLeft * rate) / 100);
          this.addHistory(`${this.formatNumber(rate)}% de ${this.formatNumber(this.algLeft)}`, this.X, "%");
          this.algWaitingRight = false;
        } else if (this.algOp === "*" && this.algLeft !== null) {
          this.X = cleanZero((this.algLeft * rate) / 100);
          this.addHistory(`${this.formatNumber(rate)}% de ${this.formatNumber(this.algLeft)}`, this.X, "%");
          this.algOp = null;
          this.algLeft = null;
          this.algWaitingRight = true;
          this.stackLift = true;
        } else if (this.algOp === "/" && this.algLeft !== null) {
          if (rate === 0) {
            this.error = "Error 0";
            this.algOp = null;
            this.algLeft = null;
            this.algWaitingRight = false;
            return;
          }
          this.X = cleanZero(this.algLeft / (rate / 100));
          this.addHistory(`${this.formatNumber(this.algLeft)} ÷ ${this.formatNumber(rate)}%`, this.X, "%");
          this.algOp = null;
          this.algLeft = null;
          this.algWaitingRight = true;
          this.stackLift = true;
        } else {
          this.X = cleanZero(rate / 100);
          this.addHistory(`${this.formatNumber(rate)}%`, this.X, "%");
          this.algWaitingRight = true;
          this.stackLift = true;
        }
        return;
      }

      // Classic RPN %, Δ%, %T (in ALG, Δ% and %T use algLeft when active or Y)
      const baseY =
        this.mode === "ALG" && this.algLeft !== null ? this.algLeft : this.Y;
      const rateX = this.X;
      let res;
      let label;
      if (keyId === "PCT") {
        res = (baseY * rateX) / 100;
        label = `${this.formatNumber(rateX)}% de ${this.formatNumber(baseY)}`;
      } else if (keyId === "DELTA_PCT") {
        if (baseY === 0) {
          this.error = "Error 0";
          return;
        }
        res = ((rateX - baseY) / baseY) * 100;
        label = `Δ% (${this.formatNumber(baseY)} → ${this.formatNumber(rateX)})`;
      } else {
        if (baseY === 0) {
          this.error = "Error 0";
          return;
        }
        res = (rateX / baseY) * 100;
        label = `%T (${this.formatNumber(rateX)} ÷ ${this.formatNumber(baseY)})`;
      }
      if (!isFiniteNum(res)) {
        this.error = "Error 0";
        return;
      }
      this.lastX = rateX;
      this.X = cleanZero(res);
      this.addHistory(label, this.X, "%");
      if (this.mode === "ALG") {
        this.algOp = null;
        this.algLeft = null;
        this.algWaitingRight = true;
      }
      this.stackLift = true;
    }

    handleFactorial() {
      const n = this.X;
      if (n < 0 || !Number.isInteger(n) || n > 69) {
        this.error = "Error 0";
        return;
      }
      let prod = 1;
      for (let k = 2; k <= n; k++) prod *= k;
      this.lastX = this.X;
      this.X = prod;
      this.addHistory(`${n}!`, this.X, "MAT");
      this.stackLift = true;
      this.algWaitingRight = false;
    }

    handleSimpleInterest() {
      const n = this.tvm.n;
      const r = this.tvm.i / 100;
      const pv = this.tvm.PV;
      const int360 = cleanZero((-pv * r * n) / 360);
      const int365 = cleanZero((-pv * r * n) / 365);
      this.T = this.Z;
      this.Z = int365;
      this.Y = cleanZero(-pv);
      this.X = int360;
      this.addHistory(
        `Juros Simples (${n}d @ ${this.formatNumber(this.tvm.i)}% a.a. | 365d=${this.formatNumber(int365)})`,
        this.X,
        "INT"
      );
      this.finishAlgStandalone();
    }

    // =========================================================================
    // Date Calculations (D.MY and M.DY): ΔDYS and DATE
    // =========================================================================
    parseCalcDate(num) {
      const abs = Math.abs(num);
      const s = abs.toFixed(6);
      const [p1Str, decPart] = s.split(".");
      const p1 = parseInt(p1Str, 10);
      const p2 = parseInt(decPart.slice(0, 2), 10);
      const year = parseInt(decPart.slice(2, 6), 10);

      const day = this.dmyMode ? p1 : p2;
      const month = this.dmyMode ? p2 : p1;

      if (year < 1583 || year > 4040 || month < 1 || month > 12 || day < 1 || day > 31) {
        return null;
      }
      const dt = new Date(Date.UTC(year, month - 1, day));
      if (
        dt.getUTCFullYear() !== year ||
        dt.getUTCMonth() !== month - 1 ||
        dt.getUTCDate() !== day
      ) {
        return null;
      }
      return { dt, day, month, year };
    }

    encodeCalcDate(dt) {
      const day = dt.getUTCDate();
      const month = dt.getUTCMonth() + 1;
      const year = dt.getUTCFullYear();
      const dStr = String(day).padStart(2, "0");
      const mStr = String(month).padStart(2, "0");
      const yStr = String(year).padStart(4, "0");
      return this.dmyMode
        ? parseFloat(`${day}.${mStr}${yStr}`)
        : parseFloat(`${month}.${dStr}${yStr}`);
    }

    formatCalcDateDisplay(dt) {
      const day = dt.getUTCDate();
      const month = dt.getUTCMonth() + 1;
      const year = dt.getUTCFullYear();
      const dStr = String(day).padStart(2, "0");
      const mStr = String(month).padStart(2, "0");
      const yStr = String(year).padStart(4, "0");
      const utcDow = dt.getUTCDay(); // 0=Sun..6=Sat
      const isoDow = utcDow === 0 ? 7 : utcDow; // HP 12C: 1=Mon..7=Sun
      const sep = this.seps.dec;
      return this.dmyMode
        ? `${dStr}${sep}${mStr}.${yStr} ${isoDow}`
        : `${mStr}${sep}${dStr}.${yStr} ${isoDow}`;
    }

    static calcDays360Chrono(start, end) {
      const z1 = start.day === 31 ? 30 : start.day;
      const z2 = end.day === 31 && start.day >= 30 ? 30 : end.day;
      return 360 * (end.year - start.year) + 30 * (end.month - start.month) + (z2 - z1);
    }

    handleDeltaDays() {
      const d1 = this.parseCalcDate(this.Y);
      const d2 = this.parseCalcDate(this.X);
      if (!d1 || !d2) {
        this.error = "Error 8";
        return;
      }
      const actualDays = Math.round((d2.dt.getTime() - d1.dt.getTime()) / 86400000);
      const days360 =
        d2.dt.getTime() >= d1.dt.getTime()
          ? CalculatorEngine.calcDays360Chrono(d1, d2)
          : -CalculatorEngine.calcDays360Chrono(d2, d1);

      this.lastX = this.X;
      this.T = this.Z;
      this.Z = this.Y;
      this.Y = days360;
      this.X = actualDays;
      this.addHistory(
        `ΔDYS (${d1.day}/${d1.month}/${d1.year} → ${d2.day}/${d2.month}/${d2.year} | 360d=${days360})`,
        this.X,
        "DATA"
      );
      this.finishAlgStandalone();
    }

    handleDateAdd() {
      const base = this.parseCalcDate(this.Y);
      const delta = Math.round(this.X);
      if (!base || !Number.isFinite(delta)) {
        this.error = "Error 8";
        return;
      }
      const target = new Date(base.dt.getTime() + delta * 86400000);
      if (target.getUTCFullYear() < 1583 || target.getUTCFullYear() > 4040) {
        this.error = "Error 8";
        return;
      }
      this.lastX = this.X;
      this.X = this.encodeCalcDate(target);
      this.dateDisplay = this.formatCalcDateDisplay(target);
      const tDay = String(target.getUTCDate()).padStart(2, "0");
      const tMon = String(target.getUTCMonth() + 1).padStart(2, "0");
      const tYr = target.getUTCFullYear();
      this.addHistory(
        `DATE (${base.day}/${base.month}/${base.year} ${delta >= 0 ? "+" : ""}${delta}d → ${tDay}/${tMon}/${tYr})`,
        this.X,
        "DATA"
      );
      this.finishAlgStandalone();
    }

    // =========================================================================
    // Depreciation: SL, SOYD, DB
    // =========================================================================
    handleDepreciation(method) {
      const cost = this.tvm.PV;
      const salvage = this.tvm.FV;
      const life = Math.round(this.tvm.n);
      const yr = Math.round(this.X);
      if (life <= 0 || yr < 1 || yr > life) {
        this.error = "Error 5";
        return;
      }
      const depreciable = cost - salvage;
      let dep = 0;
      let rem = depreciable;

      if (method === "SL") {
        dep = depreciable / life;
        rem = depreciable - dep * yr;
      } else if (method === "SOYD") {
        const sumDigits = (life * (life + 1)) / 2;
        for (let k = 1; k <= yr; k++) {
          dep = (depreciable * (life - k + 1)) / sumDigits;
          rem -= dep;
        }
      } else if (method === "DB") {
        const factor = this.tvm.i / 100;
        let book = cost;
        for (let k = 1; k <= yr; k++) {
          dep = (book * factor) / life;
          if (book - dep < salvage) dep = Math.max(0, book - salvage);
          book -= dep;
        }
        rem = book - salvage;
      }

      this.lastX = this.X;
      this.LiftForPair(cleanZero(rem), cleanZero(dep));
    }

    LiftForPair(newY, newX) {
      this.T = this.Z;
      this.Z = this.Y;
      this.Y = newY;
      this.X = newX;
      this.finishAlgStandalone();
    }

    // =========================================================================
    // Statistics (R1..R6)
    // =========================================================================
    handleSigma(sign) {
      this.commitEntry();
      const x = this.X;
      const y = this.Y;
      this.lastX = x;
      this.mem[1] += sign * 1;
      this.mem[2] += sign * x;
      this.mem[3] += sign * x * x;
      this.mem[4] += sign * y;
      this.mem[5] += sign * y * y;
      this.mem[6] += sign * x * y;
      this.X = cleanZero(this.mem[1]);
      if (this.mode === "ALG") {
        this.algOp = null;
        this.algLeft = null;
        this.algWaitingRight = true;
      }
      this.stackLift = false;
    }

    handleMean() {
      this.commitEntry();
      const n = this.mem[1];
      if (n === 0) {
        this.error = "Error 2";
        return;
      }
      const meanX = this.mem[2] / n;
      const meanY = this.mem[4] / n;
      this.LiftForPair(cleanZero(meanY), cleanZero(meanX));
      this.addHistory(`Média x̄ (n=${n})`, this.X, "STAT");
    }

    handleStdDev() {
      this.commitEntry();
      const n = this.mem[1];
      if (n <= 1) {
        this.error = "Error 2";
        return;
      }
      const scaleX = Math.max(1, Math.abs(this.mem[3]) * n);
      const scaleY = Math.max(1, Math.abs(this.mem[5]) * n);
      const rawNumX = n * this.mem[3] - this.mem[2] * this.mem[2];
      const rawNumY = n * this.mem[5] - this.mem[4] * this.mem[4];
      if (rawNumX < -1e-10 * scaleX || rawNumY < -1e-10 * scaleY) {
        this.error = "Error 2";
        return;
      }
      const varX = Math.max(0, rawNumX) / (n * (n - 1));
      const varY = Math.max(0, rawNumY) / (n * (n - 1));
      this.LiftForPair(cleanZero(Math.sqrt(varY)), cleanZero(Math.sqrt(varX)));
      this.addHistory(`Desvio Padrão s (n=${n})`, this.X, "STAT");
    }

    handleWeightedMean() {
      this.commitEntry();
      const sumW = this.mem[2]; // weights entered in X, values in Y (Σxy / Σx)
      if (Math.abs(sumW) < 1e-15) {
        this.error = "Error 2";
        return;
      }
      if (this.mode === "RPN" && this.stackLift) this.liftStack();
      this.X = cleanZero(this.mem[6] / sumW);
      this.addHistory(`Média Ponderada x̄w`, this.X, "STAT");
      this.finishAlgStandalone();
    }

    handleLinearEst(solveFor) {
      const n = this.mem[1];
      if (n <= 1) {
        this.error = "Error 2";
        return;
      }
      const sx = this.mem[2], sx2 = this.mem[3], sy = this.mem[4], sy2 = this.mem[5], sxy = this.mem[6];
      const scaleX = Math.max(1, Math.abs(sx2) * n);
      const scaleY = Math.max(1, Math.abs(sy2) * n);
      const denX = n * sx2 - sx * sx;
      const denY = n * sy2 - sy * sy;
      if (Math.abs(denX) <= 1e-11 * scaleX || Math.abs(denY) <= 1e-11 * scaleY || denX < 0 || denY < 0) {
        this.error = "Error 2";
        return;
      }
      const B = (n * sxy - sx * sy) / denX;
      const A = (sy - B * sx) / n;
      const r = Math.max(-1, Math.min(1, (n * sxy - sx * sy) / Math.sqrt(denX * denY)));

      this.lastX = this.X;
      if (solveFor === "Y") {
        const yHat = A + B * this.X;
        this.LiftForPair(cleanZero(r), cleanZero(yHat));
      } else {
        if (Math.abs(B) < 1e-15) {
          this.error = "Error 2";
          return;
        }
        const xHat = (this.X - A) / B;
        this.LiftForPair(cleanZero(r), cleanZero(xHat));
      }
    }

    // =========================================================================
    // TVM, Cash Flows & Amortization
    // =========================================================================
    handleTVMKey(key) {
      const hadEntry = this.entryBuffer !== null;
      if (this.mode === "ALG" && this.algOp !== null && !this.algWaitingRight) {
        this.handleAlgEquals();
      } else {
        this.commitEntry();
      }
      this.algOp = null;
      this.algLeft = null;
      this.algWaitingRight = false;

      if (!hadEntry && this.tvmJustUsed) {
        const solved = this.solveTVM(key);
        if (solved !== null) {
          this.X = cleanZero(solved);
          this.tvm[key] = this.X;
          const ctx = ["n", "i", "PV", "PMT", "FV"]
            .filter((k) => k !== key && Math.abs(this.tvm[k]) > 1e-12)
            .map((k) => `${k}=${this.formatNumber(this.tvm[k], k === "n" ? 0 : 2)}`)
            .join(", ");
          this.addHistory(`Calc ${key} (${ctx})`, this.X, "TVM");
          this.tvmJustUsed = true;
          this.stackLift = true;
          this.amortizedPeriods = 0;
        }
      } else {
        this.tvm[key] = cleanZero(this.X);
        this.tvmJustUsed = true;
        this.stackLift = true;
        this.amortizedPeriods = 0;
      }
    }

    static splitOddPeriod(n) {
      if (n <= 0) return { intN: n, frac: 0 };
      const intN = Math.floor(n + 1e-11);
      const frac = Math.max(0, n - intN);
      return frac < 1e-11 ? { intN: Math.round(n), frac: 0 } : { intN, frac };
    }

    static tvmFunction(n, r, pv, pmt, fv, type, compoundOdd = true) {
      if (r <= -1) return NaN;
      const { intN, frac } = CalculatorEngine.splitOddPeriod(n);
      if (Math.abs(r) < 1e-12) return pv + pmt * intN + fv;
      const oddFactor =
        frac > 0 ? (compoundOdd ? Math.pow(1 + r, frac) : 1 + r * frac) : 1;
      const factor = Math.pow(1 + r, -intN);
      return pv * oddFactor + pmt * (1 + r * type) * ((1 - factor) / r) + fv * factor;
    }

    solveTVM(target) {
      const { n, i, PV, PMT, FV } = this.tvm;
      const type = this.beginMode ? 1 : 0;
      const r = i / 100;
      const { intN, frac } = CalculatorEngine.splitOddPeriod(n);
      const oddFactor =
        frac > 0 && Math.abs(r) >= 1e-12
          ? this.compoundOdd
            ? Math.pow(1 + r, frac)
            : 1 + r * frac
          : 1;

      if (target === "FV") {
        if (r <= -1) {
          this.error = "Error 5";
          return null;
        }
        if (Math.abs(r) < 1e-12) return -(PV + PMT * intN);
        const g = Math.pow(1 + r, intN);
        return -(PV * oddFactor * g + PMT * (1 + r * type) * ((g - 1) / r));
      }

      if (target === "PV") {
        if (r <= -1 || Math.abs(oddFactor) < 1e-15) {
          this.error = "Error 5";
          return null;
        }
        if (Math.abs(r) < 1e-12) return -(PMT * intN + FV);
        const factor = Math.pow(1 + r, -intN);
        return -(PMT * (1 + r * type) * ((1 - factor) / r) + FV * factor) / oddFactor;
      }

      if (target === "PMT") {
        if (intN < 1 || r <= -1) {
          this.error = "Error 5";
          return null;
        }
        if (Math.abs(r) < 1e-12) return -(PV + FV) / intN;
        const factor = Math.pow(1 + r, -intN);
        const denom = (1 + r * type) * ((1 - factor) / r);
        if (Math.abs(denom) < 1e-15) {
          this.error = "Error 5";
          return null;
        }
        return -(PV * oddFactor + FV * factor) / denom;
      }

      if (target === "n") {
        if (Math.abs(r) < 1e-12) {
          if (Math.abs(PMT) < 1e-15) {
            this.error = "Error 5";
            return null;
          }
          const res = -(PV + FV) / PMT;
          if (!isFiniteNum(res) || res < 0) {
            this.error = "Error 5";
            return null;
          }
          return res;
        }
        const pmtAdj = PMT * (1 + r * type);
        const num = pmtAdj - FV * r;
        const den = pmtAdj + PV * r;
        if (Math.abs(den) < 1e-15 || num / den <= 0 || 1 + r <= 0) {
          this.error = "Error 5";
          return null;
        }
        return Math.log(num / den) / Math.log(1 + r);
      }

      if (target === "i") {
        if (n <= 0) {
          this.error = "Error 5";
          return null;
        }
        // Require at least one positive and one negative cash flow (or exact zero balance)
        const flows = [PV, PMT, FV].filter((v) => Math.abs(v) > 1e-13);
        const hasPos = flows.some((v) => v > 0);
        const hasNeg = flows.some((v) => v < 0);
        if (!hasPos || !hasNeg) {
          this.error = "Error 5";
          return null;
        }
        const solvedRate = CalculatorEngine.solveRate(
          n,
          PV,
          PMT,
          FV,
          type,
          this.compoundOdd
        );
        if (solvedRate === null) {
          this.error = "Error 5";
          return null;
        }
        return solvedRate * 100;
      }

      return null;
    }

    static solveRate(n, pv, pmt, fv, type, compoundOdd = true) {
      const f = (r) =>
        CalculatorEngine.tvmFunction(n, r, pv, pmt, fv, type, compoundOdd);
      if (Math.abs(f(0)) < 1e-11) return 0;

      const grid = [
        -0.999, -0.95, -0.9, -0.75, -0.5, -0.35, -0.2, -0.1, -0.05, -0.02, -0.005,
        -0.0001, -0.000001, 0, 0.000001, 0.00001, 0.0001, 0.0005, 0.001, 0.0025,
        0.005, 0.008, 0.01, 0.015, 0.02, 0.03, 0.05, 0.08, 0.12, 0.2, 0.35, 0.5,
        0.8, 1.2, 2.0, 5.0, 10.0, 50.0, 200.0,
      ];

      let bestBracket = null;
      let prevR = grid[0];
      let prevF = f(prevR);

      for (let idx = 1; idx < grid.length; idx++) {
        const curR = grid[idx];
        const curF = f(curR);
        if (Math.abs(curF) < 1e-12) return curR;
        if (isFiniteNum(prevF) && isFiniteNum(curF) && prevF * curF < 0) {
          if (!bestBracket || (bestBracket[1] < 0 && curR >= 0)) {
            bestBracket = [prevR, curR];
          }
          if (curR > 0 && bestBracket[0] >= -0.001) break;
        }
        prevR = curR;
        prevF = curF;
      }

      if (!bestBracket) return null;
      return CalculatorEngine.brentRoot(f, bestBracket[0], bestBracket[1], 1e-12, 150);
    }

    static brentRoot(f, aInit, bInit, tol = 1e-12, maxIter = 150) {
      let a = aInit, b = bInit;
      let fa = f(a), fb = f(b);
      if (Math.abs(fa) < tol) return a;
      if (Math.abs(fb) < tol) return b;
      if (fa * fb > 0) return null;

      let c = a, fc = fa, d = b - a, e = d;
      for (let iter = 0; iter < maxIter; iter++) {
        if (fb * fc > 0) {
          c = a; fc = fa; d = b - a; e = d;
        }
        if (Math.abs(fc) < Math.abs(fb)) {
          a = b; b = c; c = a; fa = fb; fb = fc; fc = fa;
        }
        const tol1 = 2 * Number.EPSILON * Math.abs(b) + 0.5 * tol;
        const xm = 0.5 * (c - b);
        if (Math.abs(xm) <= tol1 || Math.abs(fb) < 1e-13) return b;

        if (Math.abs(e) >= tol1 && Math.abs(fa) > Math.abs(fb)) {
          let s = fb / fa, p, q;
          if (a === c) {
            p = 2 * xm * s;
            q = 1 - s;
          } else {
            q = fa / fc;
            const r = fb / fc;
            p = s * (2 * xm * q * (q - r) - (b - a) * (r - 1));
            q = (q - 1) * (r - 1) * (s - 1);
          }
          if (p > 0) q = -q;
          p = Math.abs(p);
          if (2 * p < Math.min(3 * xm * q - Math.abs(tol1 * q), Math.abs(e * q))) {
            e = d; d = p / q;
          } else {
            d = xm; e = d;
          }
        } else {
          d = xm; e = d;
        }
        a = b; fa = fb;
        b += Math.abs(d) > tol1 ? d : (xm >= 0 ? tol1 : -tol1);
        fb = f(b);
      }
      return b;
    }

    handleNj() {
      const count = Math.round(this.X);
      if (count < 1 || count > 999 || this.flows.length === 0) {
        this.error = "Error 6";
        return;
      }
      this.flows[this.flows.length - 1].count = count;
      this.finishAlgStandalone();
    }

    expandCashFlows() {
      const list = [this.cf0];
      for (const grp of this.flows) {
        const cnt = Math.max(1, Math.round(grp.count || 1));
        for (let k = 0; k < cnt; k++) list.push(grp.amount);
      }
      return list;
    }

    static computeNPVFromExpanded(expanded, rateDecimal) {
      if (rateDecimal <= -1) return NaN;
      let npv = expanded[0] || 0;
      for (let t = 1; t < expanded.length; t++) {
        npv += expanded[t] / Math.pow(1 + rateDecimal, t);
      }
      return npv;
    }

    handleNPV() {
      if (!this.cfHasInit && this.flows.length === 0) {
        this.error = "Error 6";
        return;
      }
      const expanded = this.expandCashFlows();
      const npv = CalculatorEngine.computeNPVFromExpanded(expanded, this.tvm.i / 100);
      if (!isFiniteNum(npv)) {
        this.error = "Error 5";
        return;
      }
      if (this.mode === "RPN" && this.stackLift) this.liftStack();
      this.X = cleanZero(npv);
      this.addHistory(
        `VPL / NPV (CF₀=${this.formatNumber(this.cf0)}, i=${this.formatNumber(this.tvm.i)}%)`,
        this.X,
        "VPL"
      );
      this.finishAlgStandalone();
    }

    handleIRR() {
      const expanded = this.expandCashFlows();
      if (expanded.length < 2) {
        this.error = "Error 6";
        return;
      }
      let hasPos = false, hasNeg = false;
      for (const v of expanded) {
        if (v > 0) hasPos = true;
        if (v < 0) hasNeg = true;
      }
      if (!hasPos || !hasNeg) {
        this.error = "Error 3";
        return;
      }
      const f = (r) => CalculatorEngine.computeNPVFromExpanded(expanded, r);
      const grid = [
        -0.99, -0.9, -0.75, -0.5, -0.3, -0.15, -0.05, 0.0, 0.005, 0.01, 0.02, 0.03,
        0.05, 0.08, 0.12, 0.2, 0.35, 0.5, 1.0, 2.0, 5.0, 15.0, 50.0, 200.0,
      ];
      const guess = this.tvm.i > -99 ? this.tvm.i / 100 : 0.01;
      let bestRoot = null, bestDist = Infinity;

      for (let k = 1; k < grid.length; k++) {
        const a = grid[k - 1], b = grid[k];
        const fa = f(a), fb = f(b);
        if (Math.abs(fa) < 1e-12) { bestRoot = a; break; }
        if (isFiniteNum(fa) && isFiniteNum(fb) && fa * fb <= 0) {
          const root = CalculatorEngine.brentRoot(f, a, b, 1e-12, 160);
          if (root !== null) {
            const dist = Math.abs(root - guess);
            if (dist < bestDist) { bestDist = dist; bestRoot = root; }
          }
        }
      }
      if (bestRoot === null) {
        this.error = "Error 7";
        return;
      }
      const irrPct = cleanZero(bestRoot * 100);
      if (this.mode === "RPN" && this.stackLift) this.liftStack();
      this.X = irrPct;
      this.tvm.i = irrPct;
      this.addHistory(`TIR / IRR (CF₀=${this.formatNumber(this.cf0)}, ${expanded.length - 1}p)`, this.X, "TIR");
      this.finishAlgStandalone();
    }

    handleAmortKey() {
      const periods = Math.round(this.X);
      if (!Number.isFinite(periods) || periods < 1) {
        this.error = "Error 5";
        return;
      }
      if (Math.abs(this.tvm.PV) < 1e-12) {
        this.error = "Error 5";
        return;
      }
      if (Math.abs(this.tvm.PMT) < 1e-12 && this.tvm.n > 0) {
        const autoPmt = this.solveTVM("PMT");
        if (autoPmt !== null) this.tvm.PMT = cleanZero(autoPmt);
      }
      if (Math.abs(this.tvm.PMT) < 1e-12) {
        this.error = "Error 5";
        return;
      }
      const r = this.tvm.i / 100;
      const roundPlaces = this.decimals;
      const roundStep = (val) => parseFloat(val.toFixed(roundPlaces));
      let bal = roundStep(this.tvm.PV);
      const pmt = roundStep(this.tvm.PMT);
      let totalInt = 0, totalPrin = 0;

      for (let step = 0; step < periods; step++) {
        const isFirstBegin = this.beginMode && this.amortizedPeriods === 0 && step === 0;
        const intPart = isFirstBegin ? 0 : roundStep(-bal * r);
        const prinPart = cleanZero(pmt - intPart);
        bal = cleanZero(bal + prinPart);
        totalInt = cleanZero(totalInt + intPart);
        totalPrin = cleanZero(totalPrin + prinPart);
      }
      this.amortizedPeriods += periods;
      this.tvm.PV = cleanZero(bal);
      this.tvm.n = cleanZero(this.tvm.n + periods);
      this.Z = periods;
      this.Y = cleanZero(totalPrin);
      this.X = cleanZero(totalInt);
      this.addHistory(
        `AMORT (${periods}p | Amort=${this.formatNumber(this.Y)}) → Juros`,
        this.X,
        "AMORT"
      );
      this.finishAlgStandalone();
    }

    generateAmortSchedule(system = "PRICE") {
      const absPV = Math.abs(this.tvm.PV);
      const nTotal = Math.round(this.tvm.n);
      const r = this.tvm.i / 100;
      if (absPV <= 0 || nTotal <= 0 || nTotal > 600 || r < 0) return null;

      const rows = [];
      let balance = absPV;
      let totalPayment = 0, totalInterest = 0, totalPrincipal = 0;

      if (system === "SAC") {
        const fixedPrincipal = absPV / nTotal;
        for (let p = 1; p <= nTotal; p++) {
          const interest = this.beginMode && p === 1 ? 0 : balance * r;
          const payment = fixedPrincipal + interest;
          balance = Math.max(0, balance - fixedPrincipal);
          totalPayment += payment;
          totalInterest += interest;
          totalPrincipal += fixedPrincipal;
          rows.push({
            period: p,
            payment,
            interest,
            principal: fixedPrincipal,
            balance: p === nTotal && Math.abs(balance) < 0.05 ? 0 : balance,
          });
        }
      } else {
        let pmt;
        if (r === 0) pmt = absPV / nTotal;
        else {
          const factor = Math.pow(1 + r, -nTotal);
          pmt = (absPV * r) / ((1 - factor) * (this.beginMode ? 1 + r : 1));
        }
        for (let p = 1; p <= nTotal; p++) {
          const interest = this.beginMode && p === 1 ? 0 : balance * r;
          const principal = pmt - interest;
          balance = Math.max(0, balance - principal);
          totalPayment += pmt;
          totalInterest += interest;
          totalPrincipal += principal;
          rows.push({
            period: p,
            payment: pmt,
            interest,
            principal,
            balance: p === nTotal && Math.abs(balance) < 0.05 ? 0 : balance,
          });
        }
      }
      return {
        system,
        pv: absPV,
        ratePct: this.tvm.i,
        n: nTotal,
        rows,
        totals: { payment: totalPayment, interest: totalInterest, principal: totalPrincipal },
      };
    }
  }

  return CalculatorEngine;
});
