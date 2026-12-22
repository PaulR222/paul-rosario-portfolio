import { getCalendar, githubUser } from "../src/lib/github-calendar";

const colors = ["#dfe3e1", "#9be9a8", "#40c463", "#30a14e", "#216e39"];
const dateLabel = new Intl.DateTimeFormat("en-US", { dateStyle: "long", timeZone: "UTC" });

function contributions(count: number) {
  return `${count.toLocaleString("en-US")} ${count === 1 ? "contribution" : "contributions"}`;
}

export async function GitHubCalendar() {
  const calendar = await getCalendar();
  const days = calendar?.days ?? [];
  const fullWeeks = Math.floor(days.length / 7);
  const remainder = days.length % 7;

  return (
    <a className="github-calendar" href={`https://github.com/${githubUser}`} data-nosnippet="">
      <span className="github-calendar-header">
        <span className="github-calendar-label">
          GitHub
          <svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
            <path d="M3 13 13 3M4 3h9v9" />
          </svg>
        </span>
        {calendar && <span>{contributions(calendar.total)} in the last year</span>}
      </span>
      {calendar && (
        <svg className="github-grid" viewBox={`0 0 ${Math.ceil(days.length / 7) * 10 - 2} 68`} aria-hidden="true">
          <defs>
            <pattern id="github-day" width="10" height="10" patternUnits="userSpaceOnUse">
              <rect width="8" height="8" rx="1.6" fill={colors[0]} />
            </pattern>
          </defs>
          <rect width={fullWeeks * 10} height="68" fill="url(#github-day)" />
          {remainder > 0 && <rect x={fullWeeks * 10} width="8" height={remainder * 10 - 2} fill="url(#github-day)" />}
          {days.map(({ date, count, level }, i) => count > 0 && (
            <rect key={date} x={Math.floor(i / 7) * 10} y={(i % 7) * 10} width="8" height="8" rx="1.6" fill={colors[level]}>
              <title>{`${contributions(count)} on ${dateLabel.format(date)}`}</title>
            </rect>
          ))}
        </svg>
      )}
    </a>
  );
}
