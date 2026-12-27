export const recordsKey = "fold-wars-v149-bests";
const fields = ["bestScore", "bestEbl", "bestKps", "bestGold"] as const;
type Best = Record<typeof fields[number], number>;
export type TowerRecords = Record<string, Best>;

// The sandbox can report one of 24 × 4 runs. Rebuild each row from numbers
// only, both on receipt and when restoring possibly outdated browser data.
export function mergeRecords(previous: TowerRecords, incoming: unknown): TowerRecords {
  if (!incoming || typeof incoming !== "object") return previous;
  const result = { ...previous };
  for (const [key, row] of Object.entries(incoming)) {
    if (!/^(?:[0-9]|1[0-9]|2[0-3]):(?:easy|normal|hard|unlhard)$/.test(key)) continue;
    if (!row || !fields.every(f => Number.isSafeInteger(row[f])) ||
        row.bestGold < 0 || row.bestGold > 9 || row.bestEbl < 0 || row.bestKps < 0) continue;
    const best = {} as Best;
    for (const field of fields) best[field] = Math.max(previous[key]?.[field] ?? -Infinity, row[field]);
    result[key] = best;
  }
  return result;
}

export function loadRecords(): TowerRecords {
  try {
    return mergeRecords({}, JSON.parse(localStorage.getItem(recordsKey) || "{}"));
  } catch {
    return {};
  }
}
