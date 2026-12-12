(function (root) {
  "use strict";

  // ---------- CSV parsing / serialising ----------

  function parseCSV(text) {
    if (typeof text !== "string") return [];
    // strip BOM
    if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
    var rows = [];
    var row = [];
    var field = "";
    var inQuotes = false;
    var i = 0;
    var n = text.length;
    while (i < n) {
      var ch = text[i];
      if (inQuotes) {
        if (ch === '"') {
          if (text[i + 1] === '"') { field += '"'; i += 2; continue; }
          inQuotes = false; i++; continue;
        }
        field += ch; i++; continue;
      }
      if (ch === '"') { inQuotes = true; i++; continue; }
      if (ch === ',') { row.push(field); field = ""; i++; continue; }
      if (ch === '\r') { i++; continue; }
      if (ch === '\n') { row.push(field); rows.push(row); row = []; field = ""; i++; continue; }
      field += ch; i++;
    }
    // last field / row
    if (field.length > 0 || row.length > 0) { row.push(field); rows.push(row); }
    // drop fully empty trailing rows
    while (rows.length && rows[rows.length - 1].every(function (c) { return c === ""; })) rows.pop();
    return rows;
  }

  function csvEscape(value) {
    var s = value == null ? "" : String(value);
    if (/[",\r\n]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
    return s;
  }

  function toCSV(rows) {
    return rows.map(function (r) { return r.map(csvEscape).join(","); }).join("\r\n");
  }

  // Parse a CSV file into { headers, rows } where rows are objects keyed by header.
  function parseTable(text) {
    var raw = parseCSV(text);
    if (!raw.length) return { headers: [], rows: [] };
    var headers = raw[0].map(function (h) { return h.trim(); });
    var rows = [];
    for (var r = 1; r < raw.length; r++) {
      var cells = raw[r];
      var obj = {};
      for (var c = 0; c < headers.length; c++) {
        obj[headers[c]] = cells[c] == null ? "" : cells[c];
      }
      rows.push(obj);
    }
    return { headers: headers, rows: rows };
  }

  // ---------- helpers ----------

  function isBlank(v) {
    return v == null || String(v).trim() === "";
  }

  function normKey(v) {
    return String(v == null ? "" : v).trim().toLowerCase();
  }

  // Union of headers across tables, preserving first-seen order.
  function unionHeaders(tables) {
    var seen = {};
    var out = [];
    tables.forEach(function (t) {
      (t.headers || []).forEach(function (h) {
        if (!seen[h]) { seen[h] = true; out.push(h); }
      });
    });
    return out;
  }

  // Count non-blank fields in a row across the given headers.
  function completeness(row, headers) {
    var n = 0;
    headers.forEach(function (h) { if (!isBlank(row[h])) n++; });
    return n;
  }

  // ---------- core merge ----------

  // tables: [{ name, headers, rows }]
  // keyColumns: array of header names used to identify duplicates
  // returns { headers, merged, conflicts, log, stats }
  function mergeTables(tables, keyColumns) {
    var headers = unionHeaders(tables);
    var keys = (keyColumns || []).filter(function (k) { return headers.indexOf(k) !== -1; });

    // group rows by composite key
    var groups = {};
    var order = [];
    tables.forEach(function (t) {
      (t.rows || []).forEach(function (row) {
        var keyParts = keys.map(function (k) { return normKey(row[k]); });
        var key = keyParts.join("\u0001");
        if (!groups[key]) { groups[key] = []; order.push(key); }
        groups[key].push({ row: row, source: t.name });
      });
    });

    var merged = [];
    var conflicts = [];
    var log = [];
    var totalIn = 0;
    tables.forEach(function (t) { totalIn += (t.rows || []).length; });

    order.forEach(function (key) {
      var members = groups[key];
      var keyLabel = keys.map(function (k) { return members[0].row[k]; }).join(" | ");

      // pick the most complete record as the base
      var best = members[0];
      var bestScore = completeness(best.row, headers);
      for (var m = 1; m < members.length; m++) {
        var s = completeness(members[m].row, headers);
        if (s > bestScore) { best = members[m]; bestScore = s; }
      }

      var outRow = {};
      headers.forEach(function (h) { outRow[h] = best.row[h] == null ? "" : best.row[h]; });

      // fill blanks from other members; record conflicts where non-blank values differ
      headers.forEach(function (h) {
        var values = [];
        members.forEach(function (mem) {
          var v = mem.row[h];
          if (!isBlank(v)) values.push({ value: String(v), source: mem.source });
        });
        if (values.length === 0) return;

        var distinct = {};
        values.forEach(function (v) { distinct[normKey(v.value)] = true; });
        var distinctCount = Object.keys(distinct).length;

        if (isBlank(outRow[h])) {
          outRow[h] = values[0].value;
        }

        if (distinctCount > 1) {
          conflicts.push({
            key: keyLabel,
            column: h,
            values: values
          });
        }
      });

      merged.push(outRow);

      if (members.length > 1) {
        log.push({
          key: keyLabel,
          action: "merged",
          rowsMerged: members.length,
          keptFrom: best.source,
          completeness: bestScore + "/" + headers.length
        });
      } else {
        log.push({
          key: keyLabel,
          action: "kept",
          rowsMerged: 1,
          keptFrom: best.source,
          completeness: bestScore + "/" + headers.length
        });
      }
    });

    return {
      headers: headers,
      merged: merged,
      conflicts: conflicts,
      log: log,
      stats: {
        files: tables.length,
        rowsIn: totalIn,
        rowsOut: merged.length,
        duplicatesRemoved: totalIn - merged.length,
        conflictCount: conflicts.length
      }
    };
  }

  // Build the exportable CSV rows (array of arrays) for merged output.
  function mergedToRows(result) {
    var rows = [result.headers.slice()];
    result.merged.forEach(function (r) {
      rows.push(result.headers.map(function (h) { return r[h] == null ? "" : r[h]; }));
    });
    return rows;
  }

  // Build the exportable CSV rows for the change log.
  function logToRows(result) {
    var rows = [["key", "action", "rows_merged", "kept_from", "completeness"]];
    result.log.forEach(function (l) {
      rows.push([l.key, l.action, String(l.rowsMerged), l.keptFrom, l.completeness]);
    });
    return rows;
  }

  var api = {
    parseCSV: parseCSV,
    toCSV: toCSV,
    parseTable: parseTable,
    unionHeaders: unionHeaders,
    completeness: completeness,
    mergeTables: mergeTables,
    mergedToRows: mergedToRows,
    logToRows: logToRows
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  root.CsvDedupeLogic = api;
})(typeof window !== "undefined" ? window : this);
