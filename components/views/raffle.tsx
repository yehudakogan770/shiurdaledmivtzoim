"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Check, Copy, Ticket, Trophy, X } from "lucide-react";
import { useData } from "@/lib/data";
import { allWeeks, currentWeek } from "@/lib/dates";
import { weekTitle } from "@/lib/parsha";
import { drawWinners, raffleEntries, type RaffleEntry } from "@/lib/raffle";
import { t, tn } from "@/lib/i18n";
import { Button, Card, CardTitle, Field, IconButton, Input, Modal, Segmented, Select, cx, listClass } from "../ui";

/**
 * Admins: a raffle among everyone who went on Mivtzoim, for one week or a range of weeks.
 * One ticket for each week a person went. Nothing is saved: each draw is fresh.
 */
export function RaffleCard() {
  const { data, roster } = useData();
  const weeks = useMemo(() => allWeeks(), []);
  const [span, setSpan] = useState<"one" | "range">("one");
  const [week, setWeek] = useState(currentWeek());
  const [from, setFrom] = useState(weeks[Math.min(3, weeks.length - 1)]);
  const [to, setTo] = useState(currentWeek());
  const [out, setOut] = useState<Set<string>>(new Set());
  const [count, setCount] = useState("1");
  const [drawn, setDrawn] = useState<RaffleEntry[] | null>(null);

  const chosen = span === "one" ? [week] : weeks.filter((w) => w >= (from < to ? from : to) && w <= (from < to ? to : from));
  const { entries, unnamed, outside } = useMemo(() => raffleEntries(data.weeks, chosen, roster), [data.weeks, chosen.join(), roster]);
  const inIt = entries.filter((e) => !out.has(e.name));
  const tickets = inIt.reduce((n, e) => n + e.tickets, 0);
  const winners = Math.max(1, Math.min(inIt.length, Math.floor(Number(count)) || 1));
  const routes = (e: RaffleEntry) => [e.yeshiva, ...e.accounts.map((id) => data.names[id]).filter(Boolean)].join(" · ");
  const weekChoice = (id: string, label: string, value: string, onChange: (w: string) => void) => (
    <Field label={label} htmlFor={id}>
      <Select id={id} value={value} onChange={(e) => onChange(e.target.value)}>
        {weeks.map((w) => (
          <option key={w} value={w}>
            {weekTitle(w)}
          </option>
        ))}
      </Select>
    </Field>
  );

  return (
    <Card>
      <CardTitle sub={t("Everyone on the Shiur Daled list who is named in \"Who went?\" gets one ticket for each week they went.")}>{t("Raffle")}</CardTitle>
      <div className="grid gap-4 px-6 pb-6">
        <div>
        <Segmented
          label={t("Which weeks")}
          value={span}
          onChange={(v) => setSpan(v as "one" | "range")}
          options={[
            { value: "one", label: t("One week") },
            { value: "range", label: t("A range of weeks") },
          ]}
        />
        </div>
        {span === "one" ? (
          weekChoice("raffle-week", t("Week"), week, setWeek)
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            {weekChoice("raffle-from", t("From"), from, setFrom)}
            {weekChoice("raffle-to", t("To"), to, setTo)}
          </div>
        )}

        {roster.length === 0 ? (
          <p className="rounded-2xl bg-sunken px-4 py-3 text-sm text-muted">{t("The raffle is only for names on the Shiur Daled list, and the list is empty. Add the names under Admin, Names list.")}</p>
        ) : entries.length === 0 ? (
          <p className="rounded-2xl bg-sunken px-4 py-3 text-sm text-muted">{t("Nobody on the Shiur Daled list is named in \"Who went?\" for these weeks yet.")}</p>
        ) : (
          <>
            <p className="text-sm">
              <b className="text-base font-medium">{tn(inIt.length, "{n} person", "{n} people")}</b>
              <span className="text-muted"> · {tn(tickets, "{n} ticket", "{n} tickets")}</span>
            </p>
            <ul className={cx(listClass, "max-h-80 overflow-y-auto rounded-2xl bg-sunken")}>
              {entries.map((e) => {
                const off = out.has(e.name);
                return (
                  <li key={e.name} className={cx("flex items-center gap-3 px-4 py-2", off && "opacity-45")}>
                    <span className="min-w-0 flex-1">
                      {/* A Hebrew name still starts on the same side as the other names. */}
                      <span className={cx("block truncate font-medium", off && "line-through")}>
                        <bdi>{e.name}</bdi>
                      </span>
                      {routes(e) && <span className="block truncate text-xs text-muted">{routes(e)}</span>}
                    </span>
                    {span === "range" && <span className="shrink-0 text-sm tabular-nums text-muted">{tn(e.tickets, "{n} ticket", "{n} tickets")}</span>}
                    <IconButton
                      type="button"
                      aria-label={off ? t("Put {name} back in", { name: e.name }) : t("Take {name} out of this raffle", { name: e.name })}
                      onClick={() => setOut((s) => new Set(off ? [...s].filter((n) => n !== e.name) : [...s, e.name]))}
                    >
                      {off ? <Check size={18} /> : <X size={18} />}
                    </IconButton>
                  </li>
                );
              })}
            </ul>
          </>
        )}
        {outside.length > 0 && roster.length > 0 && (
          <p className="text-sm text-muted">
            {t("Went, but not on the Shiur Daled list, so not in the raffle (they still count in the Duch): {names}", { names: outside.join(", ") })}
          </p>
        )}
        {unnamed.length > 0 && (
          <p className="text-sm text-muted">
            {t("Said Yes without choosing who went, so not in the raffle: {accounts}", { accounts: unnamed.map((id) => data.names[id] || t("Someone")).join(", ") })}
          </p>
        )}

        <div className="flex flex-wrap items-end gap-3">
          <Field label={t("How many winners")} htmlFor="raffle-count">
            <Input id="raffle-count" type="number" inputMode="numeric" min={1} max={Math.max(1, inIt.length)} value={count} onChange={(e) => setCount(e.target.value)} className="w-28" />
          </Field>
          <Button type="button" disabled={inIt.length === 0} onClick={() => setDrawn(drawWinners(inIt, winners))} className="h-12 px-8 text-base">
            <Ticket size={20} aria-hidden /> {t("Draw")}
          </Button>
        </div>
      </div>
      {drawn && <Draw winners={drawn} pool={inIt} onClose={() => setDrawn(null)} />}
    </Card>
  );
}

/** How long each name shows while the names spin: quick at first, then slower until it stops. */
const SPIN = Array.from({ length: 34 }, (_, i) => 55 + Math.round(Math.pow(i / 33, 3) * 420));

/** The draw on screen: the names spin and land on each winner in turn. */
function Draw({ winners, pool, onClose }: { winners: RaffleEntry[]; pool: RaffleEntry[]; onClose(): void }) {
  const { notify } = useData();
  const [at, setAt] = useState(0);
  const [showing, setShowing] = useState("");
  const [landed, setLanded] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const winner = winners[at];

  useEffect(() => {
    setLanded(false);
    // People who would rather not have movement on screen get the winner right away.
    const still = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const others = pool.filter((e) => e.name !== winner.name).map((e) => e.name);
    let step = 0;
    const tick = () => {
      if (still || !others.length || step >= SPIN.length) {
        setShowing(winner.name);
        setLanded(true);
        return;
      }
      setShowing(others[Math.floor(Math.random() * others.length)]);
      timer.current = setTimeout(tick, SPIN[step++]);
    };
    tick();
    return () => clearTimeout(timer.current);
  }, [at, winner, pool]);

  const done = landed && at === winners.length - 1;
  const copy = () => navigator.clipboard?.writeText(winners.map((w) => w.name).join("\n")).then(() => notify(t("Winners copied.")));

  return (
    <Modal onClose={() => done && onClose()} blur>
      <div role="dialog" aria-modal="true" aria-label={t("Raffle")} onClick={(e) => e.stopPropagation()} className="grid w-[min(92vw,44rem)] gap-5 rounded-[28px] bg-card p-6 text-center shadow-pop sm:p-8">
        <p className="text-base font-medium text-accent">{winners.length > 1 ? t("Winner {n} of {total}", { n: at + 1, total: winners.length }) : t("And the winner is")}</p>
        <div aria-live="polite" className={cx("grid min-h-40 place-items-center rounded-2xl px-4 py-8 transition-colors duration-500 sm:min-h-52", landed ? "flame-fill" : "bg-sunken")}>
          <span dir="auto" className={cx("break-words font-medium leading-tight transition-transform duration-500", landed ? "scale-110 text-[2.4rem] sm:text-[3.6rem]" : "text-[2rem] text-muted sm:text-[3rem]")}>
            {showing}
          </span>
        </div>
        {at > 0 || done ? (
          <ol className="grid gap-1 text-start">
            {winners.slice(0, landed ? at + 1 : at).map((w, i) => (
              <li key={w.name} className="flex items-center gap-3 rounded-xl bg-sunken px-3 py-2">
                <Trophy size={18} aria-hidden className="shrink-0 text-accent" />
                <span className="text-sm tabular-nums text-muted">{i + 1}</span>
                <span dir="auto" className="min-w-0 flex-1 truncate font-medium">
                  {w.name}
                </span>
              </li>
            ))}
          </ol>
        ) : null}
        <div className="flex flex-wrap justify-center gap-2">
          {landed && !done && (
            <Button type="button" onClick={() => setAt(at + 1)} className="h-12 px-8 text-base">
              {t("Next winner")}
            </Button>
          )}
          {done && (
            <>
              <Button type="button" variant="tonal" onClick={copy}>
                <Copy size={18} aria-hidden /> {t("Copy the winners")}
              </Button>
              <Button type="button" onClick={onClose}>
                {t("Done")}
              </Button>
            </>
          )}
        </div>
      </div>
    </Modal>
  );
}
