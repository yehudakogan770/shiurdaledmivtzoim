import type { RosterName, WeekAnswer } from "./types";
import { rosterDisplay } from "./roster";

/**
 * The raffle: everyone on the Shiur Daled list who went on Mivtzoim gets one ticket for each week
 * they went. The names come from the "Who went?" answers, so a person on two routes still counts
 * once per week. Anyone else who went (not on the list) still counts in the Duch, but not here.
 */
export interface RaffleEntry {
  /** The name, as it was first written. */
  name: string;
  /** One for each week they went. */
  tickets: number;
  /** The accounts that named them, to tell people with the same name apart. */
  accounts: string[];
  /** Their yeshiva on the Shiur Daled list. */
  yeshiva: string;
}

const keyOf = (name: string) => name.trim().replace(/\s+/g, " ").toLowerCase();

/**
 * Everyone in the raffle for these weeks; who went but isn't on the Shiur Daled list (so isn't in
 * it); and the accounts that said Yes without naming anyone.
 */
export function raffleEntries(answers: WeekAnswer[], weeks: string[], roster: RosterName[]) {
  const onList = new Map<string, RosterName>();
  for (const r of roster) onList.set(keyOf(rosterDisplay(r)), r);
  const notOnList = new Set<string>();
  const wanted = new Set(weeks);
  const people = new Map<string, { name: string; yeshiva: string; weeks: Set<string>; accounts: Set<string> }>();
  const unnamed = new Set<string>();
  for (const a of answers) {
    if (!a.went || !wanted.has(a.week)) continue;
    const names = a.people.map((p) => p.trim()).filter(Boolean);
    if (!names.length) unnamed.add(a.user_id);
    for (const name of names) {
      const key = keyOf(name);
      const listed = onList.get(key);
      if (!listed) {
        notOnList.add(name.replace(/\s+/g, " "));
        continue;
      }
      // Written the way the list writes it, so one person always shows the same way.
      const person = people.get(key) ?? { name: rosterDisplay(listed), yeshiva: listed.yeshiva, weeks: new Set<string>(), accounts: new Set<string>() };
      person.weeks.add(a.week);
      person.accounts.add(a.user_id);
      people.set(key, person);
    }
  }
  const entries = [...people.values()].map((p) => ({ name: p.name, yeshiva: p.yeshiva, tickets: p.weeks.size, accounts: [...p.accounts] })).sort((a, b) => a.name.localeCompare(b.name));
  // Not on the list, unless the same person is in under the list's spelling.
  const outside = [...new Map([...notOnList].map((n) => [keyOf(n), n])).values()].filter((n) => !people.has(keyOf(n))).sort((a, b) => a.localeCompare(b));
  return { entries, unnamed: [...unnamed], outside };
}

/** A whole number from 0 up to (not including) `below`, as fair as the device can make it. */
function chance(below: number) {
  const limit = Math.floor(0xffffffff / below) * below;
  const box = new Uint32Array(1);
  do crypto.getRandomValues(box);
  while (box[0] >= limit);
  return box[0] % below;
}

/** Draws `count` different winners; each ticket has the same chance. */
export function drawWinners(entries: RaffleEntry[], count: number) {
  const left = entries.filter((e) => e.tickets > 0);
  const winners: RaffleEntry[] = [];
  while (winners.length < count && left.length) {
    let ticket = chance(left.reduce((n, e) => n + e.tickets, 0));
    const index = left.findIndex((e) => (ticket -= e.tickets) < 0);
    winners.push(...left.splice(index, 1));
  }
  return winners;
}
