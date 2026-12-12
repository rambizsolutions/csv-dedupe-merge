"use strict";
var assert = require("assert");
var Logic = require("../assets/logic.js");

var checks = 0;
function ok(cond, msg) {
  assert.ok(cond, msg);
  checks++;
}
function eq(a, b, msg) {
  assert.deepStrictEqual(a, b, msg);
  checks++;
}

// --- parseCSV ---
eq(Logic.parseCSV("a,b\n1,2\n"), [["a", "b"], ["1", "2"]], "basic parse");
eq(Logic.parseCSV('a,b\n"x,y",2\n'), [["a", "b"], ["x,y", "2"]], "quoted comma");
eq(Logic.parseCSV('a\n"he said ""hi"""\n'), [["a"], ['he said "hi"']], "escaped quotes");
eq(Logic.parseCSV("a,b\r\n1,2\r\n"), [["a", "b"], ["1", "2"]], "crlf");

// --- toCSV round trip ---
var rt = Logic.toCSV([["a", "b"], ["x,y", 'q"z']]);
eq(Logic.parseCSV(rt), [["a", "b"], ["x,y", 'q"z']], "round trip");

// --- parseTable ---
var t = Logic.parseTable("id,name\n1,Ann\n2,Bob\n");
eq(t.headers, ["id", "name"], "headers");
eq(t.rows.length, 2, "row count");
eq(t.rows[0].name, "Ann", "row value");

// --- unionHeaders ---
var u = Logic.unionHeaders([
  { headers: ["id", "name"] },
  { headers: ["id", "email"] }
]);
eq(u, ["id", "name", "email"], "union headers");

// --- completeness ---
eq(Logic.completeness({ a: "1", b: "", c: "x" }, ["a", "b", "c"]), 2, "completeness");

// --- mergeTables: duplicate merge keeps most complete ---
var tables = [
  { name: "a.csv", headers: ["id", "name", "email"], rows: [
    { id: "1", name: "Ann", email: "" },
    { id: "2", name: "Bob", email: "bob@x.com" }
  ]},
  { name: "b.csv", headers: ["id", "name", "email"], rows: [
    { id: "1", name: "Ann", email: "ann@x.com" },
    { id: "3", name: "Cara", email: "" }
  ]}
];
var res = Logic.mergeTables(tables, ["id"]);
eq(res.stats.rowsIn, 4, "rows in");
eq(res.stats.rowsOut, 3, "rows out");
eq(res.stats.duplicatesRemoved, 1, "dupes removed");
var ann = res.merged.filter(function (r) { return r.id === "1"; })[0];
eq(ann.email, "ann@x.com", "blank filled from other record");
eq(ann.name, "Ann", "name kept");

// --- conflict detection ---
var tables2 = [
  { name: "a.csv", headers: ["id", "city"], rows: [{ id: "1", city: "Paris" }] },
  { name: "b.csv", headers: ["id", "city"], rows: [{ id: "1", city: "Lyon" }] }
];
var res2 = Logic.mergeTables(tables2, ["id"]);
eq(res2.stats.conflictCount, 1, "one conflict");
eq(res2.conflicts[0].column, "city", "conflict column");
eq(res2.conflicts[0].values.length, 2, "conflict values");

// --- case-insensitive key matching ---
var tables3 = [
  { name: "a.csv", headers: ["id", "v"], rows: [{ id: "ABC", v: "1" }] },
  { name: "b.csv", headers: ["id", "v"], rows: [{ id: " abc ", v: "2" }] }
];
var res3 = Logic.mergeTables(tables3, ["id"]);
eq(res3.stats.rowsOut, 1, "case-insensitive key");

// --- composite key ---
var tables4 = [
  { name: "a.csv", headers: ["f", "l", "v"], rows: [{ f: "A", l: "B", v: "1" }] },
  { name: "b.csv", headers: ["f", "l", "v"], rows: [{ f: "A", l: "C", v: "2" }] }
];
var res4 = Logic.mergeTables(tables4, ["f", "l"]);
eq(res4.stats.rowsOut, 2, "composite key keeps distinct");

// --- export rows ---
var rows = Logic.mergedToRows(res);
eq(rows[0], ["id", "name", "email"], "merged header row");
eq(rows.length, 4, "merged rows incl header");
var logRows = Logic.logToRows(res);
eq(logRows[0], ["key", "action", "rows_merged", "kept_from", "completeness"], "log header");
eq(logRows.length, 4, "log rows incl header");

// --- log records merge action ---
var mergedEntry = res.log.filter(function (l) { return l.action === "merged"; });
eq(mergedEntry.length, 1, "one merged log entry");
eq(mergedEntry[0].rowsMerged, 2, "merged count");

console.log("ok - " + checks + " checks passed");
