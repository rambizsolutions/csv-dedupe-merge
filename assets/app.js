(function () {
  "use strict";
  var Logic = window.CsvDedupeLogic;

  var state = {
    tables: [],
    result: null
  };

  var dropzone = document.getElementById("dropzone");
  var fileInput = document.getElementById("file-input");
  var fileList = document.getElementById("file-list");
  var fileError = document.getElementById("file-error");
  var keyPanel = document.getElementById("key-panel");
  var keyOptions = document.getElementById("key-options");
  var keyError = document.getElementById("key-error");
  var mergeBtn = document.getElementById("merge-btn");
  var resultPanel = document.getElementById("result-panel");
  var summaryEl = document.getElementById("summary");
  var tabMerged = document.getElementById("tab-merged");
  var tabConflicts = document.getElementById("tab-conflicts");
  var tabLog = document.getElementById("tab-log");

  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function renderFileList() {
    fileList.innerHTML = "";
    state.tables.forEach(function (t) {
      var li = document.createElement("li");
      var name = document.createElement("span");
      name.textContent = t.name;
      var meta = document.createElement("span");
      meta.className = "meta";
      meta.textContent = t.rows.length + " rows, " + t.headers.length + " cols";
      li.appendChild(name);
      li.appendChild(meta);
      fileList.appendChild(li);
    });
  }

  function renderKeyOptions() {
    var headers = Logic.unionHeaders(state.tables);
    keyOptions.innerHTML = "";
    headers.forEach(function (h) {
      var label = document.createElement("label");
      var cb = document.createElement("input");
      cb.type = "checkbox";
      cb.value = h;
      cb.addEventListener("change", updateMergeEnabled);
      label.appendChild(cb);
      label.appendChild(document.createTextNode(h));
      keyOptions.appendChild(label);
    });
    updateMergeEnabled();
  }

  function selectedKeys() {
    var out = [];
    keyOptions.querySelectorAll("input:checked").forEach(function (cb) { out.push(cb.value); });
    return out;
  }

  function updateMergeEnabled() {
    mergeBtn.disabled = selectedKeys().length === 0;
  }

  function addFiles(files) {
    fileError.textContent = "";
    var pending = files.length;
    if (!pending) return;
    Array.prototype.forEach.call(files, function (file) {
      if (!/\.csv$/i.test(file.name)) {
        fileError.textContent = "Skipped non-CSV file: " + file.name;
        pending--;
        if (pending === 0) afterLoad();
        return;
      }
      var reader = new FileReader();
      reader.onload = function () {
        try {
          var table = Logic.parseTable(String(reader.result));
          if (!table.headers.length) {
            fileError.textContent = "No header row found in " + file.name;
          } else {
            state.tables.push({ name: file.name, headers: table.headers, rows: table.rows });
          }
        } catch (e) {
          fileError.textContent = "Could not read " + file.name;
        }
        pending--;
        if (pending === 0) afterLoad();
      };
      reader.onerror = function () {
        fileError.textContent = "Could not read " + file.name;
        pending--;
        if (pending === 0) afterLoad();
      };
      reader.readAsText(file);
    });
  }

  function afterLoad() {
    renderFileList();
    if (state.tables.length >= 2) {
      keyPanel.hidden = false;
      renderKeyOptions();
    } else {
      keyPanel.hidden = true;
    }
    resultPanel.hidden = true;
    state.result = null;
  }

  function renderSummary(stats) {
    var items = [
      [stats.files, "files"],
      [stats.rowsIn, "rows in"],
      [stats.rowsOut, "rows out"],
      [stats.duplicatesRemoved, "duplicates removed"],
      [stats.conflictCount, "conflicts"]
    ];
    summaryEl.innerHTML = items.map(function (it) {
      return '<div class="stat"><div class="n">' + esc(it[0]) + '</div><div class="l">' + esc(it[1]) + '</div></div>';
    }).join("");
  }

  function renderMerged(result) {
    if (!result.merged.length) { tabMerged.innerHTML = '<p class="empty">No rows.</p>'; return; }
    var html = "<table><thead><tr>";
    result.headers.forEach(function (h) { html += "<th>" + esc(h) + "</th>"; });
    html += "</tr></thead><tbody>";
    result.merged.forEach(function (r) {
      html += "<tr>";
      result.headers.forEach(function (h) { html += "<td>" + esc(r[h]) + "</td>"; });
      html += "</tr>";
    });
    html += "</tbody></table>";
    tabMerged.innerHTML = html;
  }

  function renderConflicts(result) {
    if (!result.conflicts.length) { tabConflicts.innerHTML = '<p class="empty">No conflicts found.</p>'; return; }
    var html = "<table><thead><tr><th>Key</th><th>Column</th><th>Values</th></tr></thead><tbody>";
    result.conflicts.forEach(function (c) {
      var vals = c.values.map(function (v) {
        return '<span class="val">' + esc(v.value) + ' <span class="badge">' + esc(v.source) + '</span></span>';
      }).join("");
      html += "<tr><td>" + esc(c.key) + "</td><td>" + esc(c.column) + "</td><td class=\"conflict\">" + vals + "</td></tr>";
    });
    html += "</tbody></table>";
    tabConflicts.innerHTML = html;
  }

  function renderLog(result) {
    if (!result.log.length) { tabLog.innerHTML = '<p class="empty">No log entries.</p>'; return; }
    var html = "<table><thead><tr><th>Key</th><th>Action</th><th>Rows merged</th><th>Kept from</th><th>Completeness</th></tr></thead><tbody>";
    result.log.forEach(function (l) {
      var badge = l.action === "merged" ? '<span class="badge warn">merged</span>' : '<span class="badge good">kept</span>';
      html += "<tr><td>" + esc(l.key) + "</td><td>" + badge + "</td><td>" + esc(l.rowsMerged) + "</td><td>" + esc(l.keptFrom) + "</td><td>" + esc(l.completeness) + "</td></tr>";
    });
    html += "</tbody></table>";
    tabLog.innerHTML = html;
  }

  function download(filename, text) {
    var blob = new Blob([text], { type: "text/csv;charset=utf-8" });
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }

  // ---- events ----
  dropzone.addEventListener("click", function () { fileInput.click(); });
  dropzone.addEventListener("keydown", function (e) {
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); fileInput.click(); }
  });
  fileInput.addEventListener("change", function () {
    if (fileInput.files && fileInput.files.length) addFiles(fileInput.files);
    fileInput.value = "";
  });
  ["dragenter", "dragover"].forEach(function (ev) {
    dropzone.addEventListener(ev, function (e) { e.preventDefault(); dropzone.classList.add("drag"); });
  });
  ["dragleave", "drop"].forEach(function (ev) {
    dropzone.addEventListener(ev, function (e) { e.preventDefault(); dropzone.classList.remove("drag"); });
  });
  dropzone.addEventListener("drop", function (e) {
    if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files.length) addFiles(e.dataTransfer.files);
  });

  mergeBtn.addEventListener("click", function () {
    var keys = selectedKeys();
    if (!keys.length) { keyError.textContent = "Pick at least one key column."; return; }
    keyError.textContent = "";
    var result = Logic.mergeTables(state.tables, keys);
    state.result = result;
    renderSummary(result.stats);
    renderMerged(result);
    renderConflicts(result);
    renderLog(result);
    resultPanel.hidden = false;
    resultPanel.scrollIntoView({ behavior: "smooth", block: "start" });
  });

  document.querySelectorAll(".tab").forEach(function (tab) {
    tab.addEventListener("click", function () {
      document.querySelectorAll(".tab").forEach(function (t) { t.classList.remove("active"); });
      tab.classList.add("active");
      var name = tab.getAttribute("data-tab");
      tabMerged.hidden = name !== "merged";
      tabConflicts.hidden = name !== "conflicts";
      tabLog.hidden = name !== "log";
    });
  });

  document.getElementById("export-csv").addEventListener("click", function () {
    if (!state.result) return;
    download("deduplicated.csv", Logic.toCSV(Logic.mergedToRows(state.result)));
  });
  document.getElementById("export-log").addEventListener("click", function () {
    if (!state.result) return;
    download("change-log.csv", Logic.toCSV(Logic.logToRows(state.result)));
  });
})();
