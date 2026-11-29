import { readFileSync, writeFileSync } from "node:fs";

const data = JSON.parse(readFileSync("docs/capture/journey.json", "utf8"));
const { log, frames, marks } = data;

function framesBetween(from, to) {
  const inside = frames.filter((t) => t >= from && t <= to);
  if (inside.length < 2) return { fps: null, worstMs: null };
  let worst = 0;
  for (let index = 1; index < inside.length; index += 1) worst = Math.max(worst, inside[index] - inside[index - 1]);
  return { fps: Math.round(((inside.length - 1) * 1000) / (inside[inside.length - 1] - inside[0])), worstMs: Math.round(worst) };
}

const transitions = [];
for (let index = 0; index < log.length; index += 1) {
  const entry = log[index];
  if (!entry.key.includes("/transitioning/")) continue;
  const end = log.slice(index + 1).find((next) => next.key.includes("/ready/"));
  if (!end) continue;
  transitions.push({ to: end.key, ms: Math.round(end.t - entry.t), ...framesBetween(entry.t, end.t) });
}

const steady = [
  ["exterior", marks.hover - 1500, marks.hover],
  ["dollhouse", marks.dollhouse, marks.enter],
  ["interior bathroom", marks.bathroom, marks.back1],
].map(([name, from, to]) => ({ name, ...framesBetween(from, to) }));

const report = {
  renderer: data.renderer,
  console: data.console,
  wallSeconds: data.wallSeconds,
  hoverMs: Math.round(marks.hovered - marks.hover),
  selectToPlanReadyMs: Math.round(marks.plan - marks.select),
  transitions,
  steady,
  lastStats: data.stats,
};
writeFileSync("docs/capture/journey-report.json", JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
