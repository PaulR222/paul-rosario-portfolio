import { getCalendar } from "../src/lib/github-calendar";
import { ContributionGrid } from "./ContributionGrid";

const colors = ["#dfe3e1", "#9be9a8", "#40c463", "#30a14e", "#216e39"];
const month = new Intl.DateTimeFormat("en-US", { month: "short", timeZone: "UTC" });

export async function GitHubCalendar() {
  const days = await getCalendar();
  if (!days) return null;

  const weeks = Math.ceil(days.length / 7);
  const fullWeeks = Math.floor(days.length / 7);
  const remainder = days.length % 7;
  const first = days[0].date;
  const last = days[days.length - 1].date;

  return (
    <div className="github-calendar" data-nosnippet="">
      <div className="github-months" aria-hidden="true">
        {days.map(({ date }, i) => {
          if (new Date(date).getUTCDate() !== 1) return null;
          const week = Math.floor(i / 7);
          if (weeks - week < 3) return null;
          return <span key={date} style={{ left: `${100 * week / weeks}%` }}>{month.format(date)}</span>;
        })}
      </div>
      <ContributionGrid start={first} counts={days.map(day => day.count)}>
        <svg className="github-grid" viewBox={`0 0 ${weeks * 10 - 2} 68`} aria-hidden="true">
          <defs>
            <pattern id="github-day" width="10" height="10" patternUnits="userSpaceOnUse">
              <rect width="8" height="8" rx="1.6" fill={colors[0]} />
            </pattern>
          </defs>
          <rect width={fullWeeks * 10} height="68" fill="url(#github-day)" />
          {remainder > 0 && <rect x={fullWeeks * 10} width="8" height={remainder * 10 - 2} fill="url(#github-day)" />}
          {days.map(({ date, level }, i) => level > 0 && (
            <rect key={date} x={Math.floor(i / 7) * 10} y={(i % 7) * 10} width="8" height="8" rx="1.6" fill={colors[level]} />
          ))}
        </svg>
      </ContributionGrid>
      <div className="github-years" aria-hidden="true">
        <span>{new Date(first).getUTCFullYear()}</span>
        <span>{new Date(last).getUTCFullYear()}</span>
      </div>
    </div>
  );
}
