export const githubUser = "PaulR222";

const dayMs = 86_400_000;

// GitHub's public profile calendar is an HTML table ordered by weekday.
// Extract only the dates, levels and counts. Never embed the remote markup.
export function parseCalendar(html: string) {
  const cells = /<td\b([^>]*\bdata-date="(\d{4}-\d{2}-\d{2})"[^>]*)>\s*<\/td>\s*<tool-tip\b[^>]*>\s*(No|[\d,]+) contributions?\b/gi;
  const days = Array.from(html.matchAll(cells), ([, attributes, date, count]) => ({
    date: Date.parse(date),
    level: Number(attributes.match(/\bdata-level="([0-4])"/)?.[1]),
    count: count.toLowerCase() === "no" ? 0 : Number(count.replaceAll(",", "")),
  })).sort((a, b) => a.date - b.date);

  // Reject incomplete responses instead of shifting contributions to wrong dates.
  if (days.length < 365 || days.length > 373 || new Date(days[0].date).getUTCDay() !== 0) return null;
  if (days.some((day, i) => day.date !== days[0].date + i * dayMs ||
    !Number.isInteger(day.level) || !Number.isSafeInteger(day.count) ||
    (day.level === 0) !== (day.count === 0))) return null;

  return { days, total: days.reduce((sum, day) => sum + day.count, 0) };
}

export async function getCalendar() {
  try {
    const response = await fetch(`https://github.com/users/${githubUser}/contributions`, {
      headers: { Accept: "text/html", "Accept-Language": "en" },
      next: { revalidate: 3600 },
      signal: AbortSignal.timeout(3000),
    });
    return response.ok ? parseCalendar(await response.text()) : null;
  } catch {
    return null;
  }
}
