// Milestone Deadline Check — a GitHub Action with no dependencies.
// Reads the repository's milestones with the workflow's own token (nothing is
// sent anywhere else), flags overdue and due-soon milestones, and scores the
// repository's track record with the rules of the ZAVQERA Deadline Study.

import { appendFileSync } from "node:fs";
import { attention, badgeMarkdown, scoreMilestones } from "./rules.mjs";
import { annotations, renderSummary } from "./report.mjs";

export function input(name, fallback = "", env = process.env) {
  const value = env[`INPUT_${name.replace(/ /g, "_").toUpperCase()}`];
  return value === undefined || value.trim() === "" ? fallback : value.trim();
}

export async function fetchMilestones({ repo, token, api, fetchImpl = fetch }) {
  const all = [];
  for (let page = 1; page <= 50; page += 1) {
    const response = await fetchImpl(`${api}/repos/${repo}/milestones?state=all&per_page=100&page=${page}`, {
      headers: {
        Accept: "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
        "User-Agent": "milestone-deadline-check",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
    });
    if (!response.ok) {
      const hint = response.status === 403 || response.status === 404
        ? " Give the job `permissions: issues: read` (milestones are part of the Issues API)."
        : "";
      throw new Error(`GitHub answered ${response.status} when reading milestones of ${repo}.${hint}`);
    }
    const batch = await response.json();
    all.push(...batch);
    if (batch.length < 100) break;
  }
  return all;
}

export async function run({ env = process.env, fetchImpl = fetch, now = Date.now(), log = console.log } = {}) {
  const repo = input("repository", env.GITHUB_REPOSITORY, env);
  const token = input("token", "", env);
  const api = env.GITHUB_API_URL || "https://api.github.com";
  const warnDays = Math.max(0, Number.parseInt(input("warn-days", "3", env), 10) || 0);
  const failOnOverdue = input("fail-on-overdue", "false", env).toLowerCase() === "true";
  const writeSummary = input("summary", "true", env).toLowerCase() !== "false";

  if (!repo || !/^[\w.-]+\/[\w.-]+$/.test(repo)) throw new Error(`Not a repository name: "${repo}"`);

  const milestones = await fetchMilestones({ repo, token, api, fetchImpl });
  const score = scoreMilestones(milestones, now);
  const { overdue, dueSoon } = attention(milestones, now, warnDays);

  for (const line of annotations({ overdue, dueSoon })) log(line);
  log(`${milestones.length} milestones read; ${overdue.length} overdue, ${dueSoon.length} due within ${warnDays} days; on-time score ${score.onTimePct === null ? "n/a (nothing to score yet)" : `${score.onTimePct}% of ${score.decided}`}.`);

  if (writeSummary && env.GITHUB_STEP_SUMMARY) {
    appendFileSync(env.GITHUB_STEP_SUMMARY, renderSummary({ repo, score, overdue, dueSoon, warnDays }));
  }
  if (env.GITHUB_OUTPUT) {
    const outputs = {
      "on-time-pct": score.onTimePct ?? "",
      "scored": score.decided,
      "overdue": overdue.length,
      "due-soon": dueSoon.length,
      "badge-markdown": badgeMarkdown(repo, score.onTimePct),
    };
    appendFileSync(env.GITHUB_OUTPUT, Object.entries(outputs).map(([k, v]) => `${k}=${v}\n`).join(""));
  }
  if (failOnOverdue && overdue.length) {
    throw new Error(`${overdue.length} milestone${overdue.length === 1 ? " is" : "s are"} past due.`);
  }
  return { score, overdue, dueSoon };
}

const isEntry = process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href;
if (isEntry) {
  run().catch((error) => {
    console.log(`::error::${String(error.message).replace(/%/g, "%25").replace(/\r?\n/g, "%0A")}`);
    process.exitCode = 1;
  });
}
