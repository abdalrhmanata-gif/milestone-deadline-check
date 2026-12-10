// The rules of the ZAVQERA Deadline Study (https://zavqera.com/deadlines),
// so a repository's score here means exactly what the study's 16.4% means.
//
// A milestone is scored when it has a due date, holds at least one issue or
// pull request, and its due day ended at least 7 days ago. The whole due day
// counts (24 hours of grace for time zones).

export const DAY = 86400000;
export const STUDY = { onTimePct: 16.4, milestones: 17790, url: "https://zavqera.com/deadlines" };

/** @returns {"on_time"|"late"|"open_with_work"|"done_not_closed"|null} */
export function classifyMilestone(m, now) {
  if (!m || !m.due_on) return null;
  const deadline = Date.parse(m.due_on) + DAY;
  if (!(deadline <= now - 7 * DAY)) return null;
  const open = Number(m.open_issues) || 0;
  const closed = Number(m.closed_issues) || 0;
  if (open + closed === 0) return null;
  if (m.state === "closed") return Date.parse(m.closed_at) <= deadline ? "on_time" : "late";
  return open > 0 ? "open_with_work" : "done_not_closed";
}

export function scoreMilestones(milestones, now) {
  const counts = { on_time: 0, late: 0, open_with_work: 0, done_not_closed: 0 };
  for (const m of milestones) {
    const status = classifyMilestone(m, now);
    if (status) counts[status] += 1;
  }
  const decided = counts.on_time + counts.late + counts.open_with_work + counts.done_not_closed;
  const onTimePct = decided ? Math.round((1000 * counts.on_time) / decided) / 10 : null;
  return { ...counts, decided, onTimePct };
}

// Open milestones that need attention now: past their due day (overdue) or
// due within `warnDays` days (due soon). Milestones with no open work are
// listed as overdue too, because the fix is simply to close them.
export function attention(milestones, now, warnDays = 3) {
  const overdue = [];
  const dueSoon = [];
  for (const m of milestones) {
    if (m.state !== "open" || !m.due_on) continue;
    const deadline = Date.parse(m.due_on) + DAY;
    const item = {
      title: m.title, url: m.html_url, number: m.number,
      open: Number(m.open_issues) || 0, closed: Number(m.closed_issues) || 0,
      due: m.due_on.slice(0, 10),
    };
    if (deadline <= now) {
      overdue.push({ ...item, daysOverdue: Math.floor((now - deadline) / DAY) });
    } else if (deadline - now <= warnDays * DAY) {
      dueSoon.push({ ...item, daysLeft: Math.max(0, Math.ceil((deadline - now) / DAY) - 1) });
    }
  }
  overdue.sort((a, b) => b.daysOverdue - a.daysOverdue);
  dueSoon.sort((a, b) => a.daysLeft - b.daysLeft);
  return { overdue, dueSoon };
}

export function badgeColor(pct) {
  if (pct === null) return "lightgrey";
  if (pct >= 50) return "brightgreen";
  if (pct >= 30) return "green";
  if (pct >= 15) return "yellow";
  return "orange";
}

export function badgeMarkdown(repo, pct) {
  const label = pct === null ? "n%2Fa" : `${pct}%25`;
  const img = `https://img.shields.io/badge/deadlines%20met-${label}-${badgeColor(pct)}`;
  return `[![Deadlines met](${img})](${STUDY.url}?repo=${repo})`;
}
