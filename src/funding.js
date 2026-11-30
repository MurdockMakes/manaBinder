import { readFile } from "node:fs/promises";
import { check } from "./security.js";
const date = /^\d{4}-\d{2}-\d{2}$/;
const amount = (value) => Number.isSafeInteger(value) && value >= 0;
const text = (value, max = 120) =>
  typeof value === "string" && value.trim().length > 0 && value.length <= max;
export function summarizeFunding(ledger) {
  check(
    ledger &&
      /^[A-Z]{3}$/.test(ledger.currency) &&
      date.test(ledger.updatedAt) &&
      date.test(ledger.period?.start) &&
      date.test(ledger.period?.end) &&
      ledger.period.start <= ledger.period.end &&
      Array.isArray(ledger.costs) &&
      Array.isArray(ledger.contributions),
    503,
    "Funding ledger unavailable",
  );
  const costs = ledger.costs.map((c) => {
    check(
      text(c.name) &&
        text(c.provider, 60) &&
        amount(c.amountCents) &&
        ["month", "year"].includes(c.interval) &&
        typeof c.estimate === "boolean",
      503,
      "Invalid funding cost",
    );
    return {
      name: c.name,
      provider: c.provider,
      amountCents: c.amountCents,
      interval: c.interval,
      estimate: c.estimate,
      yearlyCents: c.interval === "month" ? c.amountCents * 12 : c.amountCents,
    };
  });
  const contributions = ledger.contributions.map((c) => {
    check(
      date.test(c.date) &&
        c.date >= ledger.period.start &&
        c.date <= ledger.period.end &&
        text(c.source, 60) &&
        amount(c.amountCents) &&
        amount(c.feesCents ?? 0) &&
        (c.feesCents ?? 0) <= c.amountCents,
      503,
      "Invalid funding contribution",
    );
    return {
      date: c.date,
      source: c.source,
      amountCents: c.amountCents,
      feesCents: c.feesCents ?? 0,
    };
  });
  const sum = (rows, key) => rows.reduce((total, row) => total + row[key], 0);
  const neededCents = sum(costs, "yearlyCents"),
    grossCents = sum(contributions, "amountCents"),
    feesCents = sum(contributions, "feesCents"),
    receivedCents = grossCents - feesCents;
  return {
    currency: ledger.currency,
    updatedAt: ledger.updatedAt,
    period: { start: ledger.period.start, end: ledger.period.end },
    sourceUrl: text(ledger.sourceUrl, 300) ? ledger.sourceUrl : null,
    note: text(ledger.note, 600) ? ledger.note : null,
    neededCents,
    grossCents,
    feesCents,
    receivedCents,
    remainingCents: Math.max(0, neededCents - receivedCents),
    surplusCents: Math.max(0, receivedCents - neededCents),
    percentCovered:
      neededCents === 0 ? 100 : Math.floor((receivedCents / neededCents) * 100),
    costs,
    contributions: contributions.sort((a, b) => b.date.localeCompare(a.date)),
  };
}
export async function loadFunding(
  file = new URL("../data/funding.json", import.meta.url),
) {
  let ledger;
  try {
    ledger = JSON.parse(await readFile(file, "utf8"));
  } catch {
    check(false, 503, "Funding ledger unavailable");
  }
  return summarizeFunding(ledger);
}
