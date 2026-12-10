import { STUDY, badgeMarkdown } from "./rules.mjs";

const esc = (text) => String(text).replace(/\|/g, "\\|").replace(/[\r\n]+/g, " ");
const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;

// The job summary: what needs attention now, then the repository's
// track record measured like the Deadline Study.
export function renderSummary({ repo, score, overdue, dueSoon, warnDays }) {
  const lines = ["## Milestone deadlines", ""];

  if (!overdue.length && !dueSoon.length) {
    lines.push(`No open milestone is overdue or due in the next ${plural(warnDays, "day")}.`, "");
  }
  if (overdue.length) {
    lines.push(`### Overdue (${overdue.length})`, "", "| Milestone | Due | Overdue by | Open / closed |", "|---|---|---|---|");
    for (const m of overdue) {
      const note = m.open === 0 ? " · all work done, close it" : "";
      lines.push(`| [${esc(m.title)}](${m.url}) | ${m.due} | ${plural(m.daysOverdue, "day")} | ${m.open} / ${m.closed}${note} |`);
    }
    lines.push("");
  }
  if (dueSoon.length) {
    lines.push(`### Due soon (${dueSoon.length})`, "", "| Milestone | Due | Days left | Open / closed |", "|---|---|---|---|");
    for (const m of dueSoon) lines.push(`| [${esc(m.title)}](${m.url}) | ${m.due} | ${m.daysLeft} | ${m.open} / ${m.closed} |`);
    lines.push("");
  }

  lines.push("### Track record", "");
  if (score.decided === 0) {
    lines.push("No milestone with a due date that passed more than a week ago yet, so there is no score.", "");
  } else {
    const vs = score.onTimePct >= STUDY.onTimePct ? "above" : "below";
    lines.push(
      `**${score.onTimePct}%** of ${plural(score.decided, "milestone")} were closed by their due date — ${vs} the ${STUDY.onTimePct}% measured across ${STUDY.milestones.toLocaleString("en-US")} public GitHub milestones.`,
      "",
      "| Closed on time | Closed late | Still open with work | Work done, never closed |",
      "|---|---|---|---|",
      `| ${score.on_time} | ${score.late} | ${score.open_with_work} | ${score.done_not_closed} |`,
      "",
      "<details><summary>Add the badge to your README</summary>",
      "",
      "```markdown",
      badgeMarkdown(repo, score.onTimePct),
      "```",
      "</details>",
      "",
    );
  }
  lines.push(`<sub>Scored with the rules of the [Deadline Study](${STUDY.url}): a milestone counts once its due day ended a week ago; the whole due day counts.</sub>`, "");
  return lines.join("\n");
}

// Workflow commands: one annotation per overdue or due-soon milestone.
const cmd = (text) => String(text).replace(/%/g, "%25").replace(/\r/g, "%0D").replace(/\n/g, "%0A");
const prop = (text) => cmd(text).replace(/:/g, "%3A").replace(/,/g, "%2C");

export function annotations({ overdue, dueSoon }) {
  const out = [];
  for (const m of overdue) {
    const what = m.open === 0 ? "all work is done but the milestone is still open" : `${plural(m.open, "open item")} left`;
    out.push(`::warning title=${prop(`Milestone overdue: ${m.title}`)}::${cmd(`Due ${m.due}, ${plural(m.daysOverdue, "day")} ago; ${what}. ${m.url}`)}`);
  }
  for (const m of dueSoon) {
    out.push(`::notice title=${prop(`Milestone due soon: ${m.title}`)}::${cmd(`Due ${m.due} (${plural(m.daysLeft, "day")} left); ${plural(m.open, "open item")}. ${m.url}`)}`);
  }
  return out;
}
