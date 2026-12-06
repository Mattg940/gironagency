/**
 * DeskSide Academy — Institutional Live Excel Formula DAG Engine (MIT / Zero-Dep)
 * Supports cross-sheet references ('01_Assumptions'!E8), ranges (C6:G6),
 * live cascading recalculation across multi-sheet workbooks, cycle protection,
 * and 45+ Wall Street Financial, Math, Logic, and Lookup functions.
 */
(function (root) {
  "use strict";

  function colToIndex(col) {
    let n = 0;
    const u = col.toUpperCase();
    for (let i = 0; i < u.length; i++) n = n * 26 + (u.charCodeAt(i) - 64);
    return n;
  }

  function indexToCol(n) {
    let s = "";
    while (n > 0) {
      const rem = (n - 1) % 26;
      s = String.fromCharCode(65 + rem) + s;
      n = Math.floor((n - 1) / 26);
    }
    return s;
  }

  function parseCellRef(ref) {
    const m = String(ref).replace(/\$/g, "").match(/^([A-Za-z]{1,3})(\d+)$/);
    if (!m) return null;
    return { col: colToIndex(m[1]), row: parseInt(m[2], 10), ref: m[1].toUpperCase() + m[2] };
  }

  function expandRange(sheetName, startRef, endRef) {
    const a = parseCellRef(startRef);
    const b = parseCellRef(endRef);
    if (!a || !b) return [];
    const r1 = Math.min(a.row, b.row), r2 = Math.max(a.row, b.row);
    const c1 = Math.min(a.col, b.col), c2 = Math.max(a.col, b.col);
    const out = [];
    for (let r = r1; r <= r2; r++) {
      for (let c = c1; c <= c2; c++) {
        out.push({ sheet: sheetName, ref: indexToCol(c) + r });
      }
    }
    return out;
  }

  function toNum(v) {
    if (typeof v === "number") return isFinite(v) ? v : 0;
    if (typeof v === "boolean") return v ? 1 : 0;
    if (v == null || v === "") return 0;
    const n = Number(String(v).replace(/[$,%\s,]/g, ""));
    return isNaN(n) ? 0 : n;
  }

  function flattenNums(args) {
    const out = [];
    (function walk(x) {
      if (Array.isArray(x)) x.forEach(walk);
      else if (typeof x === "number" && isFinite(x)) out.push(x);
      else if (typeof x === "string" && x.trim() !== "" && !isNaN(Number(x))) out.push(Number(x));
    })(args);
    return out;
  }

  function flattenAll(args) {
    const out = [];
    (function walk(x) {
      if (Array.isArray(x)) x.forEach(walk);
      else out.push(x);
    })(args);
    return out;
  }

  function calcIRR(values, guess = 0.1) {
    const cfs = flattenNums(values);
    if (cfs.length < 2) return 0;
    let rate = guess;
    for (let iter = 0; iter < 60; iter++) {
      let npv = 0, dNpv = 0;
      for (let t = 0; t < cfs.length; t++) {
        const denom = Math.pow(1 + rate, t);
        npv += cfs[t] / denom;
        if (t > 0) dNpv -= (t * cfs[t]) / Math.pow(1 + rate, t + 1);
      }
      if (Math.abs(npv) < 1e-7) return rate;
      if (Math.abs(dNpv) < 1e-10) break;
      rate -= npv / dNpv;
      if (rate <= -0.99) rate = -0.95;
    }
    return rate;
  }

  // Tokenizer for Excel formulas
  function tokenize(expr) {
    const tokens = [];
    let i = 0;
    const s = expr.trim();
    while (i < s.length) {
      const ch = s[i];
      if (/\s/.test(ch)) { i++; continue; }
      if (ch === '"') {
        let j = i + 1, str = "";
        while (j < s.length) {
          if (s[j] === '"' && s[j + 1] === '"') { str += '"'; j += 2; }
          else if (s[j] === '"') { j++; break; }
          else { str += s[j++]; }
        }
        tokens.push({ type: "STR", val: str });
        i = j; continue;
      }
      // Sheet-qualified range or cell: '01_Assumptions'!$E$8:$G$8 or Sheet1!A1
      const sheetMatch = s.slice(i).match(/^(?:'([^']+)'|([A-Za-z0-9_.]+))!(\$?[A-Za-z]{1,3}\$?\d+(?::\$?[A-Za-z]{1,3}\$?\d+)?)/);
      if (sheetMatch) {
        tokens.push({ type: "REF", sheet: sheetMatch[1] || sheetMatch[2], raw: sheetMatch[3] });
        i += sheetMatch[0].length; continue;
      }
      // Number
      const numMatch = s.slice(i).match(/^\d+(?:\.\d+)?(?:[eE][+-]?\d+)?%?/);
      if (numMatch) {
        const raw = numMatch[0];
        const isPct = raw.endsWith("%");
        const val = parseFloat(isPct ? raw.slice(0, -1) : raw) / (isPct ? 100 : 1);
        tokens.push({ type: "NUM", val });
        i += raw.length; continue;
      }
      // Local Range A1:B5
      const rangeMatch = s.slice(i).match(/^(\$?[A-Za-z]{1,3}\$?\d+:\$?[A-Za-z]{1,3}\$?\d+)/);
      if (rangeMatch) {
        tokens.push({ type: "REF", sheet: null, raw: rangeMatch[1] });
        i += rangeMatch[0].length; continue;
      }
      // Function name (followed by '(')
      const fnMatch = s.slice(i).match(/^([A-Za-z_][A-Za-z0-9_.]*)\s*(?=\()/);
      if (fnMatch) {
        tokens.push({ type: "FN", val: fnMatch[1].toUpperCase() });
        i += fnMatch[1].length; continue;
      }
      // Local Cell Ref $C$6
      const cellMatch = s.slice(i).match(/^(\$?[A-Za-z]{1,3}\$?\d+)\b/);
      if (cellMatch) {
        tokens.push({ type: "REF", sheet: null, raw: cellMatch[1] });
        i += cellMatch[1].length; continue;
      }
      // Boolean / Identifier
      const idMatch = s.slice(i).match(/^(TRUE|FALSE)\b/i);
      if (idMatch) {
        tokens.push({ type: "BOOL", val: idMatch[1].toUpperCase() === "TRUE" });
        i += idMatch[1].length; continue;
      }
      // 2-char operators
      const two = s.slice(i, i + 2);
      if (["<>", "<=", ">="].includes(two)) {
        tokens.push({ type: "OP", val: two });
        i += 2; continue;
      }
      if ("+-*/^=<>(),:&".includes(ch)) {
        tokens.push({ type: ch === "(" || ch === ")" || ch === "," ? ch : "OP", val: ch });
        i++; continue;
      }
      i++;
    }
    return tokens;
  }

  class WorkbookEngine {
    constructor(workbookData) {
      // Deep clone so user edits can be reset cleanly
      this.original = JSON.parse(JSON.stringify(workbookData));
      this.data = JSON.parse(JSON.stringify(workbookData));
      this.sheetMap = new Map();
      this.data.sheets.forEach((s) => this.sheetMap.set(s.name, s));
      this.computed = new Map();
      this.recalculateAll();
    }

    reset() {
      this.data = JSON.parse(JSON.stringify(this.original));
      this.sheetMap = new Map();
      this.data.sheets.forEach((s) => this.sheetMap.set(s.name, s));
      this.recalculateAll();
    }

    getCellObj(sheetName, ref) {
      const sh = this.sheetMap.get(sheetName);
      if (!sh) return null;
      return sh.cells[ref.toUpperCase()] || null;
    }

    setCellInput(sheetName, ref, rawInput) {
      const sh = this.sheetMap.get(sheetName);
      if (!sh) return;
      const key = ref.toUpperCase();
      const prev = sh.cells[key] || { fmt: "", role: "input" };
      const trimmed = String(rawInput ?? "").trim();
      if (trimmed.startsWith("=")) {
        sh.cells[key] = { ...prev, raw: trimmed, f: trimmed, role: trimmed.includes("!") ? "cross_link" : "formula" };
      } else if (trimmed !== "" && !isNaN(Number(trimmed.replace(/[$,%]/g, "")))) {
        const isPct = trimmed.endsWith("%");
        const num = parseFloat(trimmed.replace(/[$,%\s,]/g, "")) / (isPct ? 100 : 1);
        sh.cells[key] = { ...prev, raw: num, val: num, f: undefined, role: prev.role === "total" ? "total" : "input" };
        delete sh.cells[key].f;
      } else {
        sh.cells[key] = { ...prev, raw: trimmed, val: trimmed, f: undefined };
        delete sh.cells[key].f;
      }
      this.recalculateAll();
    }

    recalculateAll() {
      this.computed = new Map();
      const visiting = new Set();
      for (const sh of this.data.sheets) {
        for (const ref of Object.keys(sh.cells)) {
          this.evalCell(sh.name, ref, visiting);
        }
      }
    }

    getComputedValue(sheetName, ref) {
      const k = sheetName + "!" + ref.toUpperCase();
      if (this.computed.has(k)) return this.computed.get(k);
      return this.evalCell(sheetName, ref.toUpperCase(), new Set());
    }

    evalCell(sheetName, ref, visiting) {
      const key = sheetName + "!" + ref.toUpperCase();
      if (this.computed.has(key)) return this.computed.get(key);
      const cell = this.getCellObj(sheetName, ref);
      if (!cell) { this.computed.set(key, 0); return 0; }
      if (!cell.f) {
        this.computed.set(key, cell.val != null ? cell.val : cell.raw);
        return this.computed.get(key);
      }
      if (visiting.has(key)) return cell.val != null ? cell.val : 0; // cycle fallback
      visiting.add(key);
      let result;
      try {
        result = this.evalFormula(cell.f, sheetName, visiting);
        if (typeof result === "number" && !isFinite(result)) {
          result = cell.val != null ? cell.val : "#DIV/0!";
        }
      } catch (_) {
        // Fallback to cached openpyxl value for esoteric Excel 365 formulas like =PY() or LET/LAMBDA
        result = cell.val != null ? cell.val : "#CALC!";
      }
      visiting.delete(key);
      this.computed.set(key, result);
      cell.val = result;
      return result;
    }

    evalFormula(formula, curSheet, visiting) {
      const expr = formula.trim().replace(/^=/, "");
      if (/^PY\(/i.test(expr)) {
        // Python-in-Excel cloud formula: preserve cached Python evaluation result
        throw new Error("PY_CLOUD");
      }
      const tokens = tokenize(expr);
      let pos = 0;
      const self = this;

      function peek() { return tokens[pos]; }
      function consume() { return tokens[pos++]; }

      function parseComparison() {
        let left = parseConcat();
        while (peek() && peek().type === "OP" && ["=", "<>", "<", "<=", ">", ">="].includes(peek().val)) {
          const op = consume().val;
          const right = parseConcat();
          if (op === "=") left = left == right;
          else if (op === "<>") left = left != right;
          else if (op === "<") left = toNum(left) < toNum(right);
          else if (op === "<=") left = toNum(left) <= toNum(right);
          else if (op === ">") left = toNum(left) > toNum(right);
          else if (op === ">=") left = toNum(left) >= toNum(right);
        }
        return left;
      }

      function parseConcat() {
        let left = parseAddSub();
        while (peek() && peek().type === "OP" && peek().val === "&") {
          consume();
          left = String(left ?? "") + String(parseAddSub() ?? "");
        }
        return left;
      }

      function parseAddSub() {
        let left = parseMulDiv();
        while (peek() && peek().type === "OP" && (peek().val === "+" || peek().val === "-")) {
          const op = consume().val;
          const right = parseMulDiv();
          left = op === "+" ? toNum(left) + toNum(right) : toNum(left) - toNum(right);
        }
        return left;
      }

      function parseMulDiv() {
        let left = parsePower();
        while (peek() && peek().type === "OP" && (peek().val === "*" || peek().val === "/")) {
          const op = consume().val;
          const right = parsePower();
          if (op === "*") left = toNum(left) * toNum(right);
          else {
            const d = toNum(right);
            if (d === 0) throw new Error("DIV0");
            left = toNum(left) / d;
          }
        }
        return left;
      }

      function parsePower() {
        let left = parseUnary();
        while (peek() && peek().type === "OP" && peek().val === "^") {
          consume();
          left = Math.pow(toNum(left), toNum(parseUnary()));
        }
        return left;
      }

      function parseUnary() {
        if (peek() && peek().type === "OP" && (peek().val === "-" || peek().val === "+")) {
          const op = consume().val;
          const v = toNum(parseUnary());
          return op === "-" ? -v : v;
        }
        return parsePrimary();
      }

      function parsePrimary() {
        const t = peek();
        if (!t) return 0;
        if (t.type === "NUM" || t.type === "STR" || t.type === "BOOL") { consume(); return t.val; }
        if (t.type === "(") {
          consume();
          const v = parseComparison();
          if (peek() && peek().type === ")") consume();
          return v;
        }
        if (t.type === "REF") {
          consume();
          const sh = t.sheet || curSheet;
          if (t.raw.includes(":")) {
            const [a, b] = t.raw.split(":");
            return expandRange(sh, a, b).map((c) => self.evalCell(c.sheet, c.ref, visiting));
          }
          const pr = parseCellRef(t.raw);
          return pr ? self.evalCell(sh, pr.ref, visiting) : 0;
        }
        if (t.type === "FN") {
          const fn = consume().val;
          if (peek() && peek().type === "(") consume();
          const args = [];
          if (peek() && peek().type !== ")") {
            while (true) {
              args.push(parseComparison());
              if (peek() && peek().type === ",") consume();
              else break;
            }
          }
          if (peek() && peek().type === ")") consume();
          return callExcelFn(fn, args);
        }
        consume();
        return 0;
      }

      function callExcelFn(fn, args) {
        switch (fn) {
          case "SUM": return flattenNums(args).reduce((a, b) => a + b, 0);
          case "AVERAGE": case "AVG": { const n = flattenNums(args); return n.length ? n.reduce((a, b) => a + b, 0) / n.length : 0; }
          case "MIN": { const n = flattenNums(args); return n.length ? Math.min(...n) : 0; }
          case "MAX": { const n = flattenNums(args); return n.length ? Math.max(...n) : 0; }
          case "COUNT": return flattenNums(args).length;
          case "COUNTA": return flattenAll(args).filter((v) => v !== "" && v != null).length;
          case "MEDIAN": {
            const n = flattenNums(args).sort((a, b) => a - b);
            if (!n.length) return 0;
            const m = Math.floor(n.length / 2);
            return n.length % 2 ? n[m] : (n[m - 1] + n[m]) / 2;
          }
          case "STDEV": case "STDEV.S": case "STDEV.P": {
            const n = flattenNums(args);
            if (n.length < 2) return 0;
            const mean = n.reduce((a, b) => a + b, 0) / n.length;
            const denom = fn === "STDEV.P" ? n.length : n.length - 1;
            return Math.sqrt(n.reduce((s, x) => s + (x - mean) ** 2, 0) / denom);
          }
          case "SUMPRODUCT": {
            const arrs = args.map((a) => (Array.isArray(a) ? a.map(toNum) : [toNum(a)]));
            const len = Math.min(...arrs.map((a) => a.length));
            let s = 0;
            for (let k = 0; k < len; k++) s += arrs.reduce((p, a) => p * a[k], 1);
            return s;
          }
          case "IF": return args[0] ? (args[1] ?? true) : (args[2] ?? false);
          case "IFERROR": {
            const v = args[0];
            return (typeof v === "string" && v.startsWith("#")) || (typeof v === "number" && !isFinite(v)) ? (args[1] ?? 0) : v;
          }
          case "AND": return flattenAll(args).every(Boolean);
          case "OR": return flattenAll(args).some(Boolean);
          case "NOT": return !args[0];
          case "ABS": return Math.abs(toNum(args[0]));
          case "ROUND": { const d = Math.pow(10, toNum(args[1] || 0)); return Math.round(toNum(args[0]) * d) / d; }
          case "ROUNDUP": { const d = Math.pow(10, toNum(args[1] || 0)); return Math.ceil(toNum(args[0]) * d) / d; }
          case "ROUNDDOWN": case "INT": { const d = Math.pow(10, toNum(args[1] || 0)); return Math.floor(toNum(args[0]) * d) / d; }
          case "SQRT": return Math.sqrt(Math.max(0, toNum(args[0])));
          case "POWER": return Math.pow(toNum(args[0]), toNum(args[1]));
          case "LN": return Math.log(toNum(args[0]));
          case "LOG": return Math.log(toNum(args[0])) / Math.log(toNum(args[1] || 10));
          case "LOG10": return Math.log10(toNum(args[0]));
          case "EXP": return Math.exp(toNum(args[0]));
          case "MOD": return toNum(args[0]) % toNum(args[1]);
          case "NPV": {
            const r = toNum(args[0]);
            const cfs = flattenNums(args.slice(1));
            return cfs.reduce((acc, cf, idx) => acc + cf / Math.pow(1 + r, idx + 1), 0);
          }
          case "IRR": return calcIRR(args[0], args[1] != null ? toNum(args[1]) : 0.1);
          case "PMT": {
            const r = toNum(args[0]), n = toNum(args[1]), pv = toNum(args[2]), fv = toNum(args[3] || 0);
            if (r === 0) return -(pv + fv) / n;
            const factor = Math.pow(1 + r, n);
            return -(r * (pv * factor + fv)) / (factor - 1);
          }
          case "PV": {
            const r = toNum(args[0]), n = toNum(args[1]), pmt = toNum(args[2]), fv = toNum(args[3] || 0);
            if (r === 0) return -(pmt * n + fv);
            const f = Math.pow(1 + r, n);
            return -((pmt * (f - 1)) / r + fv) / f;
          }
          case "FV": {
            const r = toNum(args[0]), n = toNum(args[1]), pmt = toNum(args[2]), pv = toNum(args[3] || 0);
            if (r === 0) return -(pv + pmt * n);
            const f = Math.pow(1 + r, n);
            return -(pv * f + (pmt * (f - 1)) / r);
          }
          case "SLN": return (toNum(args[0]) - toNum(args[1])) / Math.max(1, toNum(args[2]));
          case "SUMIF": {
            const range = flattenAll(args[0]);
            const crit = args[1];
            const sumRange = args[2] ? flattenAll(args[2]) : range;
            return range.reduce((s, v, idx) => s + (matchCriteria(v, crit) ? toNum(sumRange[idx]) : 0), 0);
          }
          case "COUNTIF": {
            const range = flattenAll(args[0]);
            const crit = args[1];
            return range.filter((v) => matchCriteria(v, crit)).length;
          }
          case "INDEX": {
            const arr = flattenAll(args[0]);
            const idx = Math.max(1, Math.round(toNum(args[1]))) - 1;
            return arr[idx] ?? 0;
          }
          case "MATCH": {
            const needle = args[0];
            const arr = flattenAll(args[1]);
            const found = arr.findIndex((v) => String(v).toLowerCase() === String(needle).toLowerCase());
            return found >= 0 ? found + 1 : 0;
          }
          case "LEFT": return String(args[0] ?? "").slice(0, toNum(args[1] || 1));
          case "RIGHT": { const s = String(args[0] ?? ""); return s.slice(Math.max(0, s.length - toNum(args[1] || 1))); }
          case "LEN": return String(args[0] ?? "").length;
          case "UPPER": return String(args[0] ?? "").toUpperCase();
          case "LOWER": return String(args[0] ?? "").toLowerCase();
          case "TRIM": return String(args[0] ?? "").trim();
          case "CONCAT": case "CONCATENATE": return flattenAll(args).map((v) => String(v ?? "")).join("");
          default: throw new Error("UNSUPPORTED_FN_" + fn);
        }
      }

      function matchCriteria(v, crit) {
        const cs = String(crit ?? "");
        const m = cs.match(/^(>=|<=|<>|>|<|=)(.+)$/);
        if (m) {
          const op = m[1], rhs = toNum(m[2]), lhs = toNum(v);
          if (op === ">") return lhs > rhs;
          if (op === ">=") return lhs >= rhs;
          if (op === "<") return lhs < rhs;
          if (op === "<=") return lhs <= rhs;
          if (op === "<>") return lhs !== rhs;
          return lhs === rhs;
        }
        return String(v ?? "").toLowerCase() === cs.toLowerCase();
      }

      return parseComparison();
    }
  }

  function formatCellValue(val, fmt) {
    if (val === null || val === undefined || val === "") return "";
    if (typeof val === "boolean") return val ? "TRUE" : "FALSE";
    if (typeof val !== "number") return String(val);
    if (!isFinite(val)) return "#ERR";
    const f = String(fmt || "");
    if (f.includes("%")) {
      const dec = (f.match(/0\.(0+)/) || [])[1]?.length ?? 1;
      return (val * 100).toFixed(dec) + "%";
    }
    if (f.includes("$") || f.includes("#,##0")) {
      const hasDollar = f.includes("$");
      const dec = (f.match(/0\.(0+)/) || [])[1]?.length ?? (Math.abs(val) < 20 && val % 1 !== 0 ? 2 : 0);
      const absStr = Math.abs(val).toLocaleString("en-US", { minimumFractionDigits: dec, maximumFractionDigits: dec });
      const prefix = hasDollar ? "$" : "";
      return val < 0 ? "(" + prefix + absStr + ")" : prefix + absStr;
    }
    if (f.includes("x")) return val.toFixed(2) + "x";
    if (Math.abs(val) >= 1000) return val.toLocaleString("en-US", { maximumFractionDigits: 1 });
    return Number.isInteger(val) ? String(val) : val.toFixed(2);
  }

  root.DESKSIDE_EXCEL = { WorkbookEngine, formatCellValue, indexToCol, colToIndex };
})(window);
