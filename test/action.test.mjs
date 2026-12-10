import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { attention, badgeMarkdown, classifyMilestone, scoreMilestones } from "../src/rules.mjs";
import { annotations, renderSummary } from "../src/report.mjs";
import { input, run } from "../src/main.mjs";

const NOW = Date.parse("2026-12-10T12:00:00Z");
const ms = (over) => ({ title: "v1", number: 1, html_url: "https://github.com/o/r/milestone/1", open_issues: 0, closed_issues: 3, state: "closed", ...over });

test("scoring follows the Deadline Study rules", () => {
  assert.equal(classifyMilestone(ms({ due_on: "2026-10-01T07:00:00Z", closed_at: "2026-10-02T06:59:00Z" }), NOW), "on_time", "whole due day counts");
  assert.equal(classifyMilestone(ms({ due_on: "2026-10-01T07:00:00Z", closed_at: "2026-10-03T00:00:00Z" }), NOW), "late");
  assert.equal(classifyMilestone(ms({ due_on: "2026-10-01T00:00:00Z", state: "open", open_issues: 2 }), NOW), "open_with_work");
  assert.equal(classifyMilestone(ms({ due_on: "2026-10-01T00:00:00Z", state: "open" }), NOW), "done_not_closed");
  assert.equal(classifyMilestone(ms({ due_on: "2026-12-06T00:00:00Z", state: "open" }), NOW), null, "less than a week past due");
  assert.equal(classifyMilestone(ms({ due_on: "2026-10-01T00:00:00Z", closed_issues: 0, state: "open" }), NOW), null, "empty");
  assert.equal(classifyMilestone(ms({ due_on: null }), NOW), null, "no due date");
  assert.deepEqual(scoreMilestones([
    ms({ due_on: "2026-10-01T00:00:00Z", closed_at: "2026-10-01T10:00:00Z" }),
    ms({ due_on: "2026-10-01T00:00:00Z", closed_at: "2026-11-01T10:00:00Z" }),
    ms({ due_on: "2026-10-01T00:00:00Z", state: "open", open_issues: 1 }),
  ], NOW), { on_time: 1, late: 1, open_with_work: 1, done_not_closed: 0, decided: 3, onTimePct: 33.3 });
});

test("attention lists overdue and due-soon open milestones", () => {
  const { overdue, dueSoon } = attention([
    ms({ title: "old", state: "open", open_issues: 2, due_on: "2026-12-01T00:00:00Z" }),
    ms({ title: "today", state: "open", open_issues: 1, due_on: "2026-12-10T00:00:00Z" }),
    ms({ title: "soon", state: "open", open_issues: 1, due_on: "2026-12-12T00:00:00Z" }),
    ms({ title: "later", state: "open", open_issues: 1, due_on: "2026-12-30T00:00:00Z" }),
    ms({ title: "closed", state: "closed", due_on: "2026-12-01T00:00:00Z", closed_at: "2026-12-01T00:00:00Z" }),
  ], NOW, 3);
  assert.deepEqual(overdue.map((m) => [m.title, m.daysOverdue]), [["old", 8]]);
  assert.deepEqual(dueSoon.map((m) => [m.title, m.daysLeft]), [["today", 0], ["soon", 2]]);
});

test("summary and annotations are safe and readable", () => {
  const overdue = [{ title: "v2 | big, release: now", url: "https://x/m/2", due: "2026-12-01", daysOverdue: 9, open: 0, closed: 4 }];
  const md = renderSummary({ repo: "o/r", score: { on_time: 1, late: 1, open_with_work: 0, done_not_closed: 0, decided: 2, onTimePct: 50 }, overdue, dueSoon: [], warnDays: 3 });
  assert.match(md, /v2 \\\| big/);
  assert.match(md, /all work done, close it/);
  assert.match(md, /\*\*50%\*\* of 2 milestones .* above the 16\.4%/);
  assert.match(md, /deadlines%20met-50%25-brightgreen/);
  const [line] = annotations({ overdue, dueSoon: [] });
  assert.match(line, /^::warning title=Milestone overdue%3A v2 \| big%2C release%3A now::Due 2026-12-01, 9 days ago; all work is done/);
  assert.equal(badgeMarkdown("o/r", null), "[![Deadlines met](https://img.shields.io/badge/deadlines%20met-n%2Fa-lightgrey)](https://zavqera.com/deadlines?repo=o/r)");
});

test("inputs read like the Actions runner provides them", () => {
  assert.equal(input("warn-days", "3", { "INPUT_WARN-DAYS": " 5 " }), "5");
  assert.equal(input("warn-days", "3", {}), "3");
});

test("run reads all pages, writes summary and outputs, and can fail on overdue", async () => {
  const dir = mkdtempSync(join(tmpdir(), "mdc-"));
  const summary = join(dir, "summary.md");
  const output = join(dir, "output.txt");
  writeFileSync(summary, "");
  writeFileSync(output, "");
  const page1 = Array.from({ length: 100 }, (_, i) => ms({ number: i, due_on: "2026-09-01T00:00:00Z", closed_at: i < 25 ? "2026-09-01T10:00:00Z" : "2026-09-20T00:00:00Z" }));
  const page2 = [ms({ number: 100, title: "late one", state: "open", open_issues: 3, due_on: "2026-12-01T00:00:00Z" })];
  const calls = [];
  const fetchImpl = async (url, options) => {
    calls.push([url, options.headers.Authorization]);
    return { ok: true, json: async () => (url.endsWith("page=1") ? page1 : page2) };
  };
  const env = { GITHUB_REPOSITORY: "o/r", "INPUT_TOKEN": "t", GITHUB_STEP_SUMMARY: summary, GITHUB_OUTPUT: output };
  const logs = [];
  const result = await run({ env, fetchImpl, now: NOW, log: (l) => logs.push(l) });
  assert.equal(calls.length, 2);
  assert.equal(calls[0][1], "Bearer t");
  assert.equal(result.score.decided, 101);
  assert.match(readFileSync(output, "utf8"), /on-time-pct=24\.8\noverdue=1|scored=101/);
  assert.match(readFileSync(summary, "utf8"), /### Overdue \(1\)/);
  assert.ok(logs.some((l) => l.startsWith("::warning")));
  await assert.rejects(run({ env: { ...env, "INPUT_FAIL-ON-OVERDUE": "true" }, fetchImpl, now: NOW, log: () => {} }), /1 milestone is past due/);
});

test("a missing permission gives a clear hint", async () => {
  const fetchImpl = async () => ({ ok: false, status: 403 });
  await assert.rejects(run({ env: { GITHUB_REPOSITORY: "o/r" }, fetchImpl, now: NOW, log: () => {} }), /permissions: issues: read/);
});
