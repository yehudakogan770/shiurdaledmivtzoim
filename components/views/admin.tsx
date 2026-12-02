"use client";

import { PhotoDriveCard } from "../photo-drive-card";
import { useMemo, useState, type ComponentType, type FormEvent, type ReactNode } from "react";
import { ChevronDown, ChevronRight, ChevronUp, Download, ClipboardList, Eye, EyeOff, KeyRound, Flame, Megaphone, Pencil, Ticket, Globe, History, Mail, Printer, Search, ShieldCheck, Sparkles, Trash2, Users, ChartColumn, ImagePlus, Signpost, X } from "lucide-react";
import { TefillinIcon } from "../icons";
import { bringBackFrom, categoryName, hiddenNowOrLater, hiddenRanges, hideFrom, orderedMivtzoim, reportColumns, type BuiltinType } from "@/lib/categories";
import { dayWithParsha, weekTitle } from "@/lib/parsha";
import { addDays, allWeeks, currentWeek, today } from "@/lib/dates";
import type { Activity, HiddenRange, PersonalCategory, Profile } from "@/lib/types";
import { ICON_CHOICES, iconForActivity, iconForCategory, iconForName } from "@/lib/category-icons";
import { useData } from "@/lib/data";
import { handle, isAdminIdentifier } from "@/lib/admin";
import { chavrusasOf, encodeChavrusa, type Chavrusa } from "@/lib/chavrusa";
import { DESTINATIONS } from "@/lib/messages";
import { PHOTOS_PROMO } from "../photos-promo";
import { ChanukahTestCard } from "../chanukah-test";
import { useNav } from "@/lib/nav";
import { ChavrusaFields, ChavrusaNames } from "../chavrusa-fields";
import { RosterCard } from "./roster-admin";
import { RaffleCard } from "./raffle";
import { Avatar, Badge, Button, ButtonLink, Card, Chip, CardTitle, CategoryIcon, Empty, Field, IconButton, Input, Modal, PageHeader, Select, Textarea, cx, listClass } from "../ui";
import { sum } from "./dashboard";
import { isRtl, t, tn } from "@/lib/i18n";

export function AdminView() {
  const { isAdmin, isOwner } = useData();
  const { Link, query } = useNav();
  if (!isAdmin) {
    return (
      <Card>
        <Empty title={t("Admins only")} icon={ShieldCheck}>
          {t("This page is for the site's administrators.")}
        </Empty>
      </Card>
    );
  }
  const sections: Section[] = [
    {
      id: "website",
      icon: Globe,
      tone: "accent",
      title: t("Website"),
      sub: isOwner ? t("The welcome text people see on the sign-up screen.") : t("The site name, the welcome text, and the Mivtzoim everyone logs."),
      // The Owner edits the site name, announcement and mivtzoim right on the Home page.
      body: isOwner ? (
        <SiteSettingsCard welcomeOnly />
      ) : (
        <div className="grid grid-cols-1 gap-3 xl:grid-cols-2">
          <SiteSettingsCard />
          <SharedCategoriesCard />
        </div>
      ),
    },
    { id: "report", href: "/report", icon: ChartColumn, tone: "sage", title: "Weekly report", sub: "How many of each item were sold each week, and how many are needed for next week." },
    { id: "signs", href: "/signs", icon: Signpost, tone: "candle", title: t("Sign Creator"), sub: t("Make a sign to print: type a header and your text, and download it.") },
    { id: "email", owner: true, href: "/email", icon: Mail, tone: "accent", title: "Emails", sub: "Write an email and send it from your Gmail to everyone with an account, or to people you choose." },
    { id: "poster", owner: true, icon: Megaphone, tone: "candle", title: "Poster", sub: "A picture that pops up for everyone when they open the site.", body: <PostersCard /> },
    { id: "people", icon: Users, tone: "sage", title: t("People"), sub: t("Find an account, change its details, set a new password, or make someone an admin."), body: <PeopleCard /> },
    { id: "names", icon: ClipboardList, tone: "ink", title: t("Names list"), sub: t("The Shiur Daled names people choose from, by yeshiva."), body: <RosterCard /> },
    { id: "raffle", icon: Ticket, tone: "candle", title: t("Raffle"), sub: t("Draw winners from everyone who went on Mivtzoim, for a week or a range of weeks."), body: <RaffleCard /> },
    { id: "export", icon: Download, tone: "accent", title: t("Export to Excel"), sub: t("Everyone's Mivtzoim for the Duch. Opens in Excel, Google Sheets or Numbers."), body: <ExportCard /> },
    { id: "drive", owner: true, icon: Printer, tone: "sage", title: t("Print copies in Google Drive"), sub: "Save every shared photo large in your Google Drive, ready to print.", body: <PhotoDriveCard /> },
    { id: "chanukah", owner: true, icon: Flame, tone: "candle", title: t("Chanukah test mode"), sub: "See Chanukah ahead of time on this phone, and try logging.", body: <ChanukahTestCard /> },
    // The Owner's History already shows everyone's entries.
    { id: "activity", owner: false, icon: History, tone: "ink", title: t("All activity"), sub: t("Everything everyone logged, newest first."), body: <ActivityCard /> },
  ];
  const mine = sections.filter((x) => x.owner === undefined || x.owner === isOwner);
  const open = mine.find((x) => x.id === query.open && x.body);

  // One action opened: just that action, with a way back to the list.
  if (open) {
    return (
      <div className="grid grid-cols-1 gap-3">
        <div className="px-1 pt-2">
          <Link href="/admin" className="-ms-3 inline-flex h-9 items-center gap-1 rounded-full px-3 text-sm font-medium text-muted hover:bg-ink/8 hover:text-ink">
            {isRtl() ? "→" : "←"} {t("Admin")}
          </Link>
        </div>
        {open.body}
      </div>
    );
  }
  return (
    <div className="grid grid-cols-1 gap-3">
      <PageHeader title={t("Admin")} subtitle={t("Edit the website and manage everyone who uses it.")} />
      {mine.map((x) => (
        <Link key={x.id} href={x.href ?? `/admin?open=${x.id}`} className="block">
          <Card className="transition hover:brightness-[.98]">
            <div className="flex items-center gap-4 px-6 py-5">
              <span className={cx("grid h-12 w-12 shrink-0 place-items-center rounded-2xl", TONES[x.tone])}>
                <x.icon size={22} aria-hidden />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-lg font-medium">{x.title}</span>
                <span className="block text-sm text-muted">{x.sub}</span>
              </span>
              <ChevronRight size={20} aria-hidden className="shrink-0 text-muted rtl:rotate-180" />
            </div>
          </Card>
        </Link>
      ))}
    </div>
  );
}

/**
 * One admin action on the Admin page: a row with an icon, what it is and what it does. It opens
 * its own page (`href`) or its own screen here (`body`). `owner` true is for the Owner only,
 * false for the other admins only.
 */
interface Section {
  id: string;
  owner?: boolean;
  href?: string;
  icon: ComponentType<{ size?: number }>;
  tone: keyof typeof TONES;
  title: string;
  sub: string;
  body?: ReactNode;
}
const TONES = {
  accent: "bg-accent-soft text-accent-on-soft",
  candle: "bg-candle-soft text-candle-on-soft",
  sage: "bg-sage-soft text-sage-on-soft",
  ink: "bg-secondary-soft text-secondary-on-soft",
};

function SiteSettingsCard({ welcomeOnly }: { welcomeOnly?: boolean }) {
  if (welcomeOnly) {
    return (
      <Card>
        <CardTitle sub={t("The site name, announcement and Mivtzoim are edited on the Home page: turn on Edit there.")}>{t("Website")}</CardTitle>
        <div className="grid gap-4 px-6 pb-5">
          <SettingField field="welcome" label="Welcome text" hint="Shown on the sign-up screen." rows={2} maxLength={200} />
        </div>
      </Card>
    );
  }
  return (
    <Card>
      <CardTitle sub={t("Shown to everyone who opens the site")}>{t("Website")}</CardTitle>
      <div className="grid gap-4 px-6 pb-5">
        <SettingField field="site_name" label="Site name" maxLength={40} required />
        <SettingField field="welcome" label="Welcome text" hint="Shown on the sign-up screen." rows={2} maxLength={200} />
        <SettingField
          field="announcement"
          label="Announcement"
          hint="Shown at the top of everyone's dashboard. Leave empty to hide it."
          rows={3}
          maxLength={500}
          placeholder="Mivtzoim this Friday at 2:00. Meet outside the shul."
          empty="No announcement right now."
        />
      </div>
    </Card>
  );
}

/**
 * One website setting, shown as plain text. It can only be typed in after tapping
 * its pencil, so a stray tap never changes anything.
 */
export function SettingField({
  field,
  label,
  hint,
  rows,
  maxLength,
  placeholder,
  empty = "Empty",
  required,
}: {
  field: "site_name" | "welcome" | "announcement";
  label: string;
  hint?: string;
  rows?: number;
  maxLength: number;
  placeholder?: string;
  empty?: string;
  required?: boolean;
}) {
  const { settings, actions, notify } = useData();
  const [draft, setDraft] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const id = `admin-${field}`;
  const value = settings[field];
  // The labels come in English (or already translated); either way they show in the chosen language.
  const shownLabel = t(label);
  const shownHint = hint ? t(hint) : hint;
  const shownPlaceholder = placeholder ? t(placeholder) : placeholder;

  async function save(e: FormEvent) {
    e.preventDefault();
    if (draft === null) return;
    if (required && !draft.trim()) return notify(t("The {field} can't be empty.", { field: shownLabel.toLowerCase() }));
    setBusy(true);
    try {
      await actions.saveSettings({ ...settings, [field]: draft.trim() });
      notify(t("{field} saved.", { field: shownLabel }));
      setDraft(null);
    } catch (err) {
      notify((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (draft === null) {
    return (
      <div className="grid gap-1.5">
        <p className="text-sm font-medium text-muted">{shownLabel}</p>
        <p className={cx("whitespace-pre-wrap break-words rounded-2xl bg-paper px-4 py-3", !value && "text-muted italic")}>{value || t(empty)}</p>
        {shownHint && <p className="px-1 text-xs text-muted">{shownHint}</p>}
        <Button variant="tonal" className="h-9 justify-self-start px-4" onClick={() => setDraft(value)} aria-label={t("Edit {field}", { field: shownLabel.toLowerCase() })}>
          <Pencil size={16} aria-hidden /> {t("Edit")}
        </Button>
      </div>
    );
  }
  return (
    <form onSubmit={save} className="grid gap-2">
      <Field label={shownLabel} htmlFor={id} hint={shownHint}>
        {rows ? (
          <Textarea id={id} rows={rows} autoFocus value={draft} onChange={(e) => setDraft(e.target.value)} maxLength={maxLength} placeholder={shownPlaceholder} />
        ) : (
          <Input id={id} autoFocus value={draft} onChange={(e) => setDraft(e.target.value)} maxLength={maxLength} placeholder={shownPlaceholder} />
        )}
      </Field>
      <div className="flex gap-2">
        <Button type="submit" disabled={busy} className="h-9 px-4">
          {busy ? t("Saving…") : t("Save")}
        </Button>
        <Button type="button" variant="ghost" className="h-9 px-3" onClick={() => setDraft(null)}>
          {t("Cancel")}
        </Button>
      </div>
    </form>
  );
}

/** The picture shown for a mivtza in the admin list. */
function ItemIcon({ item }: { item: { name: string; icon?: string; builtin?: BuiltinType } }) {
  const Icon = item.builtin === "tefillin" ? TefillinIcon : item.builtin === "shabbos_candles" ? Flame : iconForCategory(item);
  return <Icon size={18} />;
}

/** Choose the picture for a mivtza. "Auto" guesses from the name (for example Challah, Lulav, Pamphlet). */
function IconPicker({ name, value, onChange }: { name: string; value: string; onChange(value: string): void }) {
  const chosen = ICON_CHOICES.some((c) => c.id === value) ? value : "auto";
  const Guess = iconForName(name);
  const options = [{ id: "auto", label: t("Auto (from the name)"), Icon: Guess }, ...ICON_CHOICES.map((c) => ({ ...c, label: t(c.label) }))];
  return (
    <fieldset className="grid gap-2">
      <legend className="px-1 pb-2 text-sm font-medium text-muted">{t("Icon")}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map(({ id, label, Icon }) => (
          <button
            key={id}
            type="button"
            title={label}
            aria-label={label}
            aria-pressed={chosen === id}
            onClick={() => onChange(id)}
            className={cx(
              "grid h-11 w-11 place-items-center rounded-xl border transition",
              chosen === id ? "border-accent bg-accent text-accent-ink" : "border-line bg-card text-ink hover:bg-ink/5",
              id === "auto" && "border-dashed",
            )}
          >
            <Icon size={20} />
          </button>
        ))}
      </div>
      <p className="px-1 text-xs text-muted">{options.find((o) => o.id === chosen)?.label}</p>
    </fieldset>
  );
}

/** "Hidden", "Hidden since Bereshis", "Hidden from Noach on", "Hidden until Lech Lecha": the hidden mivtza's weeks now. */
function hiddenLabel(ranges: HiddenRange[]) {
  const thisWeek = currentWeek();
  const r = ranges.find((x) => !x.to || x.to > thisWeek);
  if (!r) return t("Hidden");
  const later = !!r.from && r.from > thisWeek;
  const vars = { from: r.from ? weekTitle(r.from) : "", to: r.to ? weekTitle(r.to) : "" };
  if (r.to) return !r.from ? t("Hidden until {to}", vars) : later ? t("Hidden from {from} until {to}", vars) : t("Hidden since {from} until {to}", vars);
  return !r.from ? t("Hidden") : later ? t("Hidden from {from} on", vars) : t("Hidden since {from}", vars);
}

/**
 * Hiding or bringing back a mivtza: from which week on. The other weeks stay as they were, so
 * people can still add to (or fix) the weeks it showed in. Its history is never lost.
 */
function WeekChoiceDialog({ name, hide, onChoose, onCancel }: { name: string; hide: boolean; onChoose(from: string | null): void; onCancel(): void }) {
  const thisWeek = currentWeek();
  const nextWeek = addDays(thisWeek, 7);
  const options: { value: string; label: string; hint: string }[] = hide
    ? [
        { value: nextWeek, label: t("Starting next week"), hint: t("{week}. This week and earlier weeks keep it.", { week: weekTitle(nextWeek) }) },
        { value: thisWeek, label: t("Starting this week"), hint: t("{week}. Earlier weeks keep it.", { week: weekTitle(thisWeek) }) },
        { value: "all", label: t("Every week"), hint: t("Also past weeks: nobody can add to or change it anymore.") },
      ]
    : [
        { value: nextWeek, label: t("Starting next week"), hint: t("{week}. This week and the weeks it was hidden stay hidden.", { week: weekTitle(nextWeek) }) },
        { value: thisWeek, label: t("Starting this week"), hint: t("{week}. Earlier weeks it was hidden stay hidden.", { week: weekTitle(thisWeek) }) },
        { value: "all", label: t("Every week"), hint: t("Also the weeks it was hidden, as if it never was.") },
      ];
  const [choice, setChoice] = useState(hide ? nextWeek : thisWeek);
  const Icon = hide ? EyeOff : Eye;
  return (
    <Modal onClose={onCancel}>
      <div role="dialog" aria-modal="true" aria-labelledby="hide-title" className="grid w-full max-w-md gap-4 rounded-[28px] bg-card p-6 shadow-pop" onClick={(e) => e.stopPropagation()}>
        <span className="grid h-12 w-12 place-items-center rounded-2xl bg-accent-soft text-accent-on-soft">
          <Icon size={22} aria-hidden />
        </span>
        <div className="grid gap-1">
          <h2 id="hide-title" className="text-xl font-medium">
            {hide ? t("Hide {name}", { name: t(name) }) : t("Bring back {name}", { name: t(name) })}
          </h2>
          <p className="text-sm text-muted">{hide ? t("Its history is kept, and you can bring it back anytime.") : t("Choose from which week people can add it again.")}</p>
        </div>
        <div role="radiogroup" aria-label={hide ? t("Hide starting") : t("Bring back starting")} className="grid gap-2">
          {options.map((o) => (
            <button
              key={o.value}
              type="button"
              role="radio"
              aria-checked={choice === o.value}
              onClick={() => setChoice(o.value)}
              className={cx("grid gap-0.5 rounded-2xl border px-4 py-3 text-start transition", choice === o.value ? "border-accent bg-accent-soft text-accent-on-soft" : "border-line hover:bg-ink/5")}
            >
              <span className="font-medium">{o.label}</span>
              <span className="text-sm opacity-80">{o.hint}</span>
            </button>
          ))}
        </div>
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onCancel}>
            {t("Cancel")}
          </Button>
          <Button onClick={() => onChoose(choice === "all" ? null : choice)}>
            <Icon size={16} aria-hidden /> {hide ? t("Hide") : t("Bring back")}
          </Button>
        </div>
      </div>
    </Modal>
  );
}

/** The warning before deleting a mivtza: it takes all of its history with it. */
function DeleteMivtzaDialog({ name, entries, hidden, onHide, onDelete, onCancel }: { name: string; entries: number; hidden: boolean; onHide(): void; onDelete(): void; onCancel(): void }) {
  return (
    <Modal onClose={onCancel}>
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="delete-title"
        aria-describedby="delete-text"
        className="grid w-full max-w-md gap-4 rounded-[28px] bg-card p-6 shadow-pop"
        onClick={(e) => e.stopPropagation()}
      >
        <span className="grid h-12 w-12 place-items-center rounded-2xl bg-danger-soft text-danger">
          <Trash2 size={24} aria-hidden />
        </span>
        <h2 id="delete-title" className="text-xl font-medium">
          {t("Delete {name} and all its history?", { name: t(name) })}
        </h2>
        <div id="delete-text" className="grid gap-2 text-sm">
          <p>
            {t("This deletes")} <b className="font-medium">{t(name)}</b> {t("for everyone")}{" "}
            <b className="font-medium">{t("and every {name} entry in everyone's history", { name: t(name) })}</b>
            {entries > 0 ? ` (${tn(entries, "{n} entry", "{n} entries")})` : ""}. {t("It will be gone from History, the totals and the Excel export.")}
          </p>
          <p className="font-medium text-danger">{t("This can't be undone.")}</p>
          {!hidden && <p className="text-muted">{t("Only want people to stop adding it? Hide it instead: nothing is lost, and you can show it again anytime.")}</p>}
        </div>
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="ghost" onClick={onCancel} autoFocus>
            {t("Cancel")}
          </Button>
          {!hidden && (
            <Button variant="tonal" onClick={onHide}>
              <EyeOff size={16} aria-hidden /> {t("Hide instead")}
            </Button>
          )}
          <Button variant="danger" onClick={onDelete}>
            {t("Delete everything")}
          </Button>
        </div>
      </div>
    </Modal>
  );
}

/**
 * The mivtzoim everyone has, in front-page order. With `controls` an admin can add, rename,
 * reorder, hide and delete them; without, it's just the list (hidden ones faded).
 */
export function SharedCategoriesCard({ controls = true, title = "Mivtzoim for everyone", sub }: { controls?: boolean; title?: string; sub?: string }) {
  const { shared, builtins, actions, notify, data, weeklyHiding } = useData();
  const [name, setName] = useState("");
  const [icon, setIcon] = useState("auto");
  const [busy, setBusy] = useState(false);

  async function add(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await actions.addCategory(name, "", true, icon);
      notify(t("{name} is now on everyone's front page.", { name: t(name.trim()) }));
      setName("");
      setIcon("auto");
    } catch (err) {
      notify((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const [removing, setRemoving] = useState<string | null>(null);
  const [editing, setEditing] = useState<{ key: string; name: string; icon: string } | null>(null);

  // Tefillin and Candles first, then the ones added here; all work the same way.
  type Item = { key: string; name: string; hidden: boolean; ranges: HiddenRange[]; builtin?: BuiltinType; icon?: string };
  const items: Item[] = orderedMivtzoim(builtins, shared).flatMap((m): Item[] =>
    m.builtin
      ? m.builtin.removed
        ? []
        : [{ key: m.key, name: m.builtin.name, hidden: m.builtin.hidden, ranges: m.builtin.ranges, builtin: m.builtin.type }]
      : [{ key: m.key, name: m.category.name, hidden: hiddenNowOrLater(hiddenRanges(m.category)), ranges: hiddenRanges(m.category), icon: m.category.icon }],
  );

  /** Move one up or down; the front page follows this order. */
  function move(index: number, by: -1 | 1) {
    const keys = items.map((x) => x.key);
    const to = index + by;
    if (to < 0 || to >= keys.length) return;
    [keys[index], keys[to]] = [keys[to], keys[index]];
    attempt(() => actions.reorderMivtzoim(keys));
  }
  const removedBuiltins = builtins.filter((b) => b.removed);

  async function attempt(work: () => Promise<void>, message?: string) {
    try {
      await work();
      if (message) notify(message);
    } catch (err) {
      notify((err as Error).message);
    }
  }

  async function saveEdit(e: FormEvent, item: Item) {
    e.preventDefault();
    if (!editing) return;
    const { name, icon } = editing;
    await attempt(
      () => (item.builtin ? actions.updateBuiltin(item.builtin, { name }) : actions.updateCategory(item.key, name, "", icon)),
      t("{name} was updated for everyone.", { name: t(name.trim()) }),
    );
    setEditing(null);
  }

  async function remove(item: Item) {
    setRemoving(null);
    await attempt(() => actions.deleteMivtzaEverywhere(item.key), t("{name} and its history were deleted.", { name: t(item.name) }));
  }
  const removingItem = items.find((x) => x.key === removing);
  const historyCount = (item: Item) =>
    data.activity.filter((a) => (item.builtin ? a.category_type === item.builtin : a.personal_category_id === item.key)).length;

  /** Hide, or bring back, from a week on (none: every week). Other weeks stay as they were. */
  const toggle = (item: Item, hide: boolean, from: string | null = null) =>
    attempt(
      () => actions.setHiddenWeeks(item.key, hide ? hideFrom(item.ranges, from) : bringBackFrom(item.ranges, from)),
      hide
        ? from
          ? t("{name} is hidden starting the week of {week}. Its history is kept.", { name: t(item.name), week: weekTitle(from) })
          : t("{name} is hidden in every week. Its history is kept.", { name: t(item.name) })
        : from
          ? t("{name} is back starting the week of {week}.", { name: t(item.name), week: weekTitle(from) })
          : t("{name} is back in every week.", { name: t(item.name) }),
    );
  const [hiding, setHidingState] = useState<{ item: Item; hide: boolean } | null>(null);
  // Choosing the week needs database update 009; until then it's every week, in one tap.
  const setHiding = (next: { item: Item; hide: boolean } | null) => (next && !weeklyHiding ? toggle(next.item, next.hide, null) : setHidingState(next));

  return (
    <Card>
      <CardTitle sub={sub ? t(sub) : t("Each one gets its own counter and quick-add button on everyone's front page, in this order. Use the arrows to move them.")}>{t(title)}</CardTitle>
      {items.length > 0 && (
        <ul className={listClass}>
          {items.map((item, index) => (
            <li key={item.key} className="flex items-center gap-1 px-6 py-3 sm:gap-2">
              {editing?.key === item.key ? (
                <form onSubmit={(e) => saveEdit(e, item)} className="grid w-full gap-3 py-1">
                  <Field label={t("Name")} htmlFor={`edit-name-${item.key}`}>
                    <Input id={`edit-name-${item.key}`} required autoFocus value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value })} />
                  </Field>
                  {!item.builtin && <IconPicker name={editing.name} value={editing.icon} onChange={(v) => setEditing({ ...editing, icon: v })} />}
                  <span className="flex gap-2">
                    <Button type="submit" variant="tonal" className="h-9 px-4">
                      {t("Save")}
                    </Button>
                    <Button type="button" variant="ghost" className="h-9 px-3" onClick={() => setEditing(null)}>
                      {t("Cancel")}
                    </Button>
                  </span>
                </form>
              ) : (
                <>
                  {controls && (
                  <span className="-ms-3 flex flex-col">
                    <IconButton aria-label={t("Move {name} up", { name: t(item.name) })} disabled={index === 0} onClick={() => move(index, -1)} className="h-7 w-9 disabled:opacity-25">
                      <ChevronUp size={18} />
                    </IconButton>
                    <IconButton aria-label={t("Move {name} down", { name: t(item.name) })} disabled={index === items.length - 1} onClick={() => move(index, 1)} className="h-7 w-9 disabled:opacity-25">
                      <ChevronDown size={18} />
                    </IconButton>
                  </span>
                  )}
                  <span className="flex min-w-0 flex-1 items-center gap-3">
                    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-accent-soft text-accent-on-soft">
                      <ItemIcon item={item} />
                    </span>
                    <span className="min-w-0">
                      <span className={cx("block break-words font-medium", item.hidden && "text-muted line-through")}>{t(item.name)}</span>
                      {item.hidden && <span className="block text-xs text-muted">{hiddenLabel(item.ranges)}</span>}
                    </span>
                  </span>
                  {controls && <span className="flex shrink-0 items-center">
                      {item.hidden ? (
                        <Button variant="ghost" className="h-9 shrink-0 px-3" onClick={() => setHiding({ item, hide: false })} aria-label={t("Bring back {name}", { name: t(item.name) })}>
                          <Eye size={16} aria-hidden /> <span className="hidden sm:inline">{t("Bring back")}</span>
                        </Button>
                      ) : (
                        <Button variant="ghost" className="h-9 shrink-0 px-3" onClick={() => setHiding({ item, hide: true })} aria-label={t("Hide {name}", { name: t(item.name) })}>
                          <EyeOff size={16} aria-hidden /> <span className="hidden sm:inline">{t("Hide")}</span>
                        </Button>
                      )}
                      <IconButton aria-label={t("Edit {name}", { name: t(item.name) })} onClick={() => setEditing({ key: item.key, name: item.name, icon: item.icon ?? "auto" })}>
                        <Pencil size={18} />
                      </IconButton>
                      <IconButton aria-label={t("Delete {name}", { name: t(item.name) })} onClick={() => setRemoving(item.key)}>
                        <Trash2 size={18} />
                      </IconButton>
                  </span>}
                </>
              )}
            </li>
          ))}
        </ul>
      )}
      {hiding && (
        <WeekChoiceDialog
          name={hiding.item.name}
          hide={hiding.hide}
          onChoose={(from) => {
            const { item, hide } = hiding;
            setHiding(null);
            toggle(item, hide, from);
          }}
          onCancel={() => setHiding(null)}
        />
      )}
      {removingItem && (
        <DeleteMivtzaDialog
          name={removingItem.name}
          entries={historyCount(removingItem)}
          hidden={removingItem.hidden}
          onHide={() => {
            setRemoving(null);
            setHiding({ item: removingItem, hide: true });
          }}
          onDelete={() => remove(removingItem)}
          onCancel={() => setRemoving(null)}
        />
      )}
      {controls && removedBuiltins.length > 0 && (
        <p className="flex flex-wrap items-center gap-2 px-6 pt-3 text-sm text-muted">
          {t("Removed:")}
          {removedBuiltins.map((b) => (
            <button
              key={b.type}
              type="button"
              onClick={() => attempt(() => actions.updateBuiltin(b.type, { removed: false, hidden: false }), t("{name} is back on everyone's front page.", { name: t(b.name) }))}
              className="h-8 rounded-lg border border-dashed border-outline px-3 text-sm hover:bg-ink/8"
            >
              {t("Bring back {name}", { name: t(b.name) })}
            </button>
          ))}
        </p>
      )}
      {controls ? (
      <form onSubmit={add} className="grid gap-3 px-6 pt-3 pb-6">
        <Field label={t("Name")} htmlFor="shared-name">
          <Input id="shared-name" required value={name} onChange={(e) => setName(e.target.value)} placeholder={t("Mezuzah")} />
        </Field>
        <IconPicker name={name} value={icon} onChange={setIcon} />
        <Button type="submit" variant="tonal" disabled={busy} className="justify-self-start">
          {t("Add for everyone")}
        </Button>
      </form>
      ) : (
        <div className="pb-3" />
      )}
    </Card>
  );
}

/**
 * Everything an account can be found by: its route name, username, email, its Chavrusas (English,
 * Hebrew and mothers' names), and the routes and places it made.
 */
function searchText(p: Profile, data: ReturnType<typeof useData>["data"]) {
  const chavrusas = chavrusasOf(p.partners).flatMap((c) => [c.name, c.hebrew, c.mother]);
  const routes = data.routes.filter((r) => r.created_by === p.id).flatMap((r) => [r.name, r.description ?? ""]);
  const places = data.locations.filter((l) => l.created_by === p.id).flatMap((l) => [l.name, l.address ?? "", l.type ?? ""]);
  return [p.name, p.username ?? "", p.email ?? "", ...chavrusas, ...routes, ...places].join(" ").toLowerCase();
}

function PeopleCard() {
  const { me, people, data } = useData();
  const [open, setOpen] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  // The list stays closed until it's opened or something is searched for.
  const [listOpen, setListOpen] = useState(false);
  const showList = listOpen || words.length > 0;
  // Every word typed has to match something on the account, in any order.
  const rows = [...people]
    .filter((p) => !words.length || ((text) => words.every((w) => text.includes(w)))(searchText(p, data)))
    .sort((a, b) => (a.role === b.role ? a.name.localeCompare(b.name) : a.role === "admin" ? -1 : 1));

  return (
    <Card>
      <CardTitle sub={words.length ? t("{n} of {total} accounts", { n: rows.length, total: people.length }) : tn(people.length, "{n} account", "{n} accounts")}>{t("People")}</CardTitle>
      <div className="px-6 pb-3">
        <label className="relative block">
          <Search size={18} aria-hidden className="pointer-events-none absolute start-4 top-1/2 -translate-y-1/2 text-muted" />
          <Input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t("Search by route, name, Chavrusa, username, email or place")}
            aria-label={t("Search accounts")}
            className="ps-11"
          />
          {query && (
            <button type="button" onClick={() => setQuery("")} aria-label={t("Clear search")} className="absolute end-3 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-full text-muted hover:bg-ink/8">
              <X size={16} />
            </button>
          )}
        </label>
      </div>
      {!words.length && (
        <div className="px-6 pb-3">
          <button
            type="button"
            aria-expanded={listOpen}
            onClick={() => setListOpen(!listOpen)}
            className="flex h-12 w-full items-center justify-between rounded-2xl border border-line/70 px-4 text-start font-medium hover:bg-ink/5"
          >
            <span>{listOpen ? t("Hide the list") : tn(people.length, "Show all {n} account", "Show all {n} accounts")}</span>
            <ChevronDown size={18} aria-hidden className={cx("shrink-0 text-muted transition-transform", listOpen && "rotate-180")} />
          </button>
        </div>
      )}
      {showList && rows.length === 0 && <p className="px-6 pb-5 text-sm text-muted">{t("No account matches “{q}”.", { q: query.trim() })}</p>}
      {showList && <ul className={listClass}>
        {rows.map((p) => {
          const total = sum(data.activity.filter((a) => a.user_id === p.id));
          const expanded = open === p.id;
          return (
            <li key={p.id}>
            <div className="flex flex-wrap items-center gap-3 px-6 py-3">
              <button
                type="button"
                aria-expanded={expanded}
                aria-label={expanded ? t("Hide {name}'s details", { name: p.name }) : t("Show {name}'s details", { name: p.name })}
                onClick={() => setOpen(expanded ? null : p.id)}
                className="flex min-w-0 flex-1 items-center gap-3 rounded-2xl text-start"
              >
              <Avatar name={p.name} id={p.id} src={p.avatar_url} size={40} />
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-center gap-2">
                  <span className="truncate font-medium">{p.name}</span>
                  {p.role === "admin" && <Badge tone="accent">{t("Admin")}</Badge>}
                  {p.id === me?.id && <span className="text-xs text-muted">{t("(you)")}</span>}
                </span>
                {p.username && <span className="block truncate text-sm text-muted">{handle(p.username)}</span>}
              </span>
              {p.role !== "admin" && (
                <span className="tabular text-end">
                  <span className="block text-xl">{total}</span>
                  <span className="block text-xs text-muted">{t("Mivtzoim")}</span>
                </span>
              )}
              <ChevronDown size={18} aria-hidden className={cx("shrink-0 text-muted transition-transform", expanded && "rotate-180")} />
              </button>
            </div>
            {expanded && <PersonDetails person={p} />}
            </li>
          );
        })}
      </ul>}
    </Card>
  );
}

const iconFor = (a: Activity, categories: PersonalCategory[]) => iconForActivity(a, categories);

function ActivityRow({ a, showPerson }: { a: Activity; showPerson?: boolean }) {
  const { data, actions, notify } = useData();
  const route = data.routes.find((r) => r.id === a.route_id);
  const place = data.locations.find((l) => l.id === a.location_id);
  const who = data.names[a.user_id] || t("Someone");
  const meta = [dayWithParsha(a), route?.name, place?.name].filter(Boolean).join(" · ");
  return (
    <li className="flex items-center gap-3 px-6 py-3">
      {showPerson ? <Avatar name={who} id={a.user_id} size={36} /> : <CategoryIcon type={a.category_type} icon={iconFor(a, data.categories)} />}
      <span className="min-w-0 flex-1">
        <span className="block font-medium">
          {showPerson && <>{who} · </>}
          {t(categoryName(a, data.categories))}
        </span>
        <span className="block text-sm text-muted">{meta}</span>
        {a.notes && <span className="block text-sm">{a.notes}</span>}
      </span>
      <span className="tabular text-2xl">{a.quantity}</span>
      <IconButton
        aria-label={t("Delete entry")}
        onClick={() => actions.deleteActivity(a.id).then(() => notify(t("Entry deleted.")), (err: Error) => notify(err.message))}
      >
        <Trash2 size={18} />
      </IconButton>
    </li>
  );
}

function PersonDetails({ person }: { person: Profile }) {
  const { data, builtins, shared } = useData();
  const userId = person.id;
  const rows = data.activity
    .filter((a) => a.user_id === userId)
    .sort((a, b) => (b.activity_date + b.created_at).localeCompare(a.activity_date + a.created_at));
  const routes = data.routes.filter((r) => r.created_by === userId).length;
  const categories = data.categories.filter((c) => c.user_id === userId && !c.shared).map((c) => c.name);
  const admin = person.role === "admin";
  const facts: [string, ReactNode][] = [
    ["Username", person.username ? handle(person.username) : "—"],
    ["Email", person.email || "—"],
    ["Chavrusas", chavrusasOf(person.partners).length ? <ChavrusaNames partners={person.partners} /> : t("None")],
    // Admin accounts don't log Mivtzoim, so these say nothing about them.
    ...(admin ? [] : ([
      ["Routes made", String(routes)],
      ["Own categories", categories.length ? categories.map((c) => t(c)).join(", ") : t("None")],
      ["Last active", rows[0] ? dayWithParsha(rows[0]) : t("Never")],
    ] as [string, ReactNode][])),
  ];
  // One box per mivtza (hidden ones too if this person has history with them).
  const totals: [string, number][] = reportColumns(builtins, shared, rows).map((c) => [c.label, sum(rows.filter(c.matches))]);
  return (
    <div className="mx-4 mb-4 grid gap-4 rounded-2xl bg-paper p-4">
      {/* Admin accounts don't log Mivtzoim, so they have no counts. */}
      {!admin && <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {totals.map(([label, value]) => (
          <div key={label} className="rounded-2xl bg-card px-4 py-3">
            <p className="text-xs text-muted">{t(label)}</p>
            <p className="tabular text-2xl">{value}</p>
          </div>
        ))}
      </div>}
      <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
        {facts.map(([k, v]) => (
          <div key={k} className="min-w-0">
            <dt className="text-muted">{t(k)}</dt>
            <dd className="break-words">{v}</dd>
          </div>
        ))}
      </dl>
      <div className="flex flex-wrap gap-2">
        <EditPerson person={person} />
        <SetPassword person={person} />
        <AdminRole person={person} />
        <DeletePerson person={person} />
        <MessagePerson person={person} />
      </div>
      <ReportAccess person={person} />
      {!admin && <div className="overflow-hidden rounded-2xl bg-card">
        <p className="px-6 pt-4 pb-1 text-sm font-medium">{t("Entries ({n})", { n: rows.length })}</p>
        {rows.length === 0 ? (
          <p className="px-6 pb-4 text-sm text-muted">{t("Nothing logged yet.")}</p>
        ) : (
          <ul className={listClass}>
            {rows.slice(0, 25).map((a) => (
              <ActivityRow key={a.id} a={a} />
            ))}
          </ul>
        )}
        {rows.length > 25 && <p className="px-6 py-3 text-xs text-muted">{t("Showing the latest 25. See all of them in All activity below.")}</p>}
      </div>}
    </div>
  );
}

/** For the Mivtza filter: "all", a built-in type, a mivtza's id, or "own" (people's own categories). */
function matchesMivtza(a: Activity, kind: string, shared: PersonalCategory[]) {
  if (kind === "all") return true;
  if (kind === "own") return a.category_type === "personal" && !shared.some((c) => c.id === a.personal_category_id);
  return a.category_type === kind || a.personal_category_id === kind;
}

/** Download everyone's Mivtzoim as an Excel file, organized by week. */
function ExportCard() {
  const { data, people, builtins, shared, settings, notify, chanukah } = useData();
  const weeks = allWeeks(); // newest first
  const [mode, setMode] = useState<"this" | "all" | "choose">("this");
  const [picked, setPicked] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const selected = mode === "this" ? [currentWeek()] : mode === "all" ? weeks : weeks.filter((w) => picked.includes(w));

  async function download() {
    if (selected.length === 0) return notify(t("Pick at least one week."));
    setBusy(true);
    try {
      const { buildWorkbook } = await import("@/lib/export");
      const blob = await buildWorkbook({
        weeks: selected,
        activity: data.activity,
        answers: data.weeks,
        categories: data.categories,
        builtins,
        shared,
        people,
        names: data.names,
        routes: data.routes,
        locations: data.locations,
        siteName: settings.site_name,
        chanukah: chanukah ?? [],
      });
      const range = mode === "this" ? t("Week of {date}", { date: currentWeek() }) : mode === "all" ? t("All weeks") : selected.length === 1 ? weekTitle(selected[0]).replace(/[^\w '-]/g, "").trim() : t("{n} weeks", { n: selected.length });
      const link = document.createElement("a");
      link.href = URL.createObjectURL(blob);
      link.download = `${settings.site_name} - ${range}.xlsx`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
      notify(t("Excel file downloaded."));
    } catch (err) {
      notify(t("Couldn't make the file: {error}", { error: (err as Error).message }));
    } finally {
      setBusy(false);
    }
  }

  const choice = (value: typeof mode, label: string) => (
    <label className={cx("flex cursor-pointer items-center gap-2 rounded-full border px-4 py-2 text-sm", mode === value ? "border-accent bg-accent-soft text-accent-on-soft" : "border-line")}>
      <input type="radio" name="export-mode" className="sr-only" checked={mode === value} onChange={() => setMode(value)} />
      {label}
    </label>
  );

  return (
    <Card>
      <CardTitle sub={t("Everyone's Mivtzoim for the Duch. Opens in Excel, Google Sheets or Numbers.")}>{t("Export to Excel")}</CardTitle>
      <div className="grid gap-4 px-6 pb-6">
        <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={t("Which weeks")}>
          {choice("this", t("This week"))}
          {choice("all", t("All weeks"))}
          {choice("choose", t("Choose weeks"))}
        </div>
        {mode === "choose" && (
          <div className="grid gap-2">
            <div className="flex gap-3 text-sm">
              <button type="button" className="font-medium text-accent hover:underline" onClick={() => setPicked(weeks)}>
                {t("Select all")}
              </button>
              <button type="button" className="font-medium text-accent hover:underline" onClick={() => setPicked([])}>
                {t("Clear")}
              </button>
            </div>
            <ul className="grid max-h-64 gap-1 overflow-y-auto rounded-2xl border border-line p-2">
              {weeks.map((w) => (
                <li key={w}>
                  <label className="flex cursor-pointer items-center gap-3 rounded-xl px-3 py-2 hover:bg-ink/5">
                    <input
                      type="checkbox"
                      className="h-4 w-4 accent-[var(--accent)]"
                      checked={picked.includes(w)}
                      onChange={(e) => setPicked(e.target.checked ? [...picked, w] : picked.filter((x) => x !== w))}
                    />
                    <span className="text-sm">
                      {weekTitle(w)}
                      {w === currentWeek() && <span className="ms-2 text-accent">{t("This week")}</span>}
                    </span>
                  </label>
                </li>
              ))}
            </ul>
          </div>
        )}
        <Button onClick={download} disabled={busy || selected.length === 0} className="justify-self-start">
          <Download size={16} aria-hidden /> {busy ? t("Making the file…") : selected.length > 1 ? t("Download Excel ({n} weeks)", { n: selected.length }) : t("Download Excel")}
        </Button>
        <p className="text-xs text-muted">
          {t("One page, like the Duch: each week's totals, then each route with who went (English name, and Hebrew name with the mother's name), how many of each Mivtza, and any notes.")}
        </p>
      </div>
    </Card>
  );
}

function ActivityCard() {
  const { data, people, builtins, shared } = useData();
  const [person, setPerson] = useState("all");
  const [kind, setKind] = useState("all");
  const [limit, setLimit] = useState(30);
  const rows = useMemo(
    () =>
      data.activity
        .filter((a) => (person === "all" || a.user_id === person) && matchesMivtza(a, kind, shared))
        .sort((a, b) => (b.activity_date + b.created_at).localeCompare(a.activity_date + a.created_at)),
    [data.activity, person, kind, shared],
  );
  const everyone = people.length ? people : [...new Set(data.activity.map((a) => a.user_id))].map((id) => ({ id, name: data.names[id] || t("Someone") }));

  return (
    <Card>
      <CardTitle sub={`${tn(rows.length, "{n} entry", "{n} entries")} · ${t("{n} Mivtzoim", { n: sum(rows) })}`}>{t("All activity")}</CardTitle>
      <div className="grid gap-3 px-6 pb-3 sm:grid-cols-2">
        <Field label={t("Route")} htmlFor="admin-person">
          <Select id="admin-person" value={person} onChange={(e) => { setPerson(e.target.value); setLimit(30); }}>
            <option value="all">{t("Everyone")}</option>
            {everyone.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label={t("Mivtza")} htmlFor="admin-kind">
          <Select id="admin-kind" value={kind} onChange={(e) => { setKind(e.target.value); setLimit(30); }}>
            <option value="all">{t("All Mivtzoim")}</option>
{orderedMivtzoim(builtins, shared).map((m) => (
              <option key={m.key} value={m.key}>
                {t(m.builtin ? m.builtin.name : m.category.name)}
              </option>
            ))}
            <option value="own">{t("People's own categories")}</option>
          </Select>
        </Field>
      </div>
      {rows.length === 0 ? (
        <Empty title={t("No entries")} icon={ClipboardList} />
      ) : (
        <ul className={listClass}>
          {rows.slice(0, limit).map((a) => (
            <ActivityRow key={a.id} a={a} showPerson />
          ))}
        </ul>
      )}
      {rows.length > limit && (
        <div className="px-6 pt-2 pb-6">
          <Button variant="tonal" onClick={() => setLimit(limit + 50)}>
            {t("Show more")}
          </Button>
        </div>
      )}
      {rows.length <= limit && <div className="pb-3" />}
    </Card>
  );
}

function EditPerson({ person }: { person: Profile }) {
  const { actions, notify } = useData();
  const [draft, setDraft] = useState<{ name: string; username: string; email: string; partners: Chavrusa[] } | null>(null);
  const [busy, setBusy] = useState(false);

  async function save(e: FormEvent) {
    e.preventDefault();
    if (!draft) return;
    setBusy(true);
    try {
      await actions.adminUpdatePerson(person.id, {
        name: draft.name,
        username: draft.username,
        email: draft.email,
        partners: draft.partners.filter((c) => c.name.trim() || c.hebrew.trim()).map(encodeChavrusa),
      });
      notify(t("{name}'s account was updated.", { name: draft.name.trim() }));
      setDraft(null);
    } catch (err) {
      notify((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (!draft) {
    return (
      <Button
        variant="tonal"
        className="h-9 px-4"
        onClick={() =>
          setDraft({ name: person.name, username: person.username ?? "", email: person.email ?? "", partners: chavrusasOf(person.partners) })
        }
      >
        <Pencil size={16} aria-hidden /> {t("Edit account")}
      </Button>
    );
  }
  const id = (k: string) => `person-${k}-${person.id}`;
  return (
    <form onSubmit={save} className="grid w-full gap-3 rounded-2xl bg-card p-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={t("Route name")} htmlFor={id("name")}>
          <Input id={id("name")} required value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
        </Field>
        <Field label={t("Username")} htmlFor={id("username")} hint={t("What they sign in with.")}>
          <Input id={id("username")} required autoCapitalize="none" value={draft.username} onChange={(e) => setDraft({ ...draft, username: e.target.value })} />
        </Field>
        <Field label={t("Email")} htmlFor={id("email")}>
          <Input id={id("email")} type="email" required value={draft.email} onChange={(e) => setDraft({ ...draft, email: e.target.value })} />
        </Field>
        <div className="grid gap-1.5 sm:col-span-2">
          <p className="px-1 text-sm font-medium text-muted">{t("Chavrusas")}</p>
          <ChavrusaFields value={draft.partners} onChange={(partners) => setDraft({ ...draft, partners })} idPrefix={id("partners")} forSomeoneElse />
        </div>
      </div>
      <div className="flex gap-2">
        <Button type="submit" disabled={busy} className="h-9 px-4">
          {t("Save")}
        </Button>
        <Button type="button" variant="ghost" className="h-9 px-3" onClick={() => setDraft(null)}>
          {t("Cancel")}
        </Button>
      </div>
    </form>
  );
}

/**
 * Make someone an admin (or take it away). Only from inside their account, and only
 * after the admin types their own password to confirm.
 */
function AdminRole({ person }: { person: Profile }) {
  const { me } = useData();
  const [asking, setAsking] = useState(false);
  // You can't change your own role, and the built-in admin account always stays admin.
  if (person.id === me?.id || isAdminIdentifier(person.username)) return null;
  const making = person.role !== "admin";
  return (
    <>
      <Button variant={making ? "tonal" : "secondary"} className="h-9 px-4" onClick={() => setAsking(true)}>
        <ShieldCheck size={16} aria-hidden /> {making ? t("Make admin") : t("Remove admin")}
      </Button>
      {asking && <AdminRoleDialog person={person} making={making} onClose={() => setAsking(false)} />}
    </>
  );
}

function AdminRoleDialog({ person, making, onClose }: { person: Profile; making: boolean; onClose(): void }) {
  const { auth, actions, notify } = useData();
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function confirm(e: FormEvent) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      await auth.verifyPassword(password);
      await actions.setRole(person.id, making ? "admin" : "user");
      notify(making ? t("{name} is now an admin.", { name: person.name }) : t("{name} is no longer an admin.", { name: person.name }));
      onClose();
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <Modal onClose={onClose} blur>
      <form
        role="dialog"
        aria-modal="true"
        aria-labelledby="role-title"
        onSubmit={confirm}
        onClick={(e) => e.stopPropagation()}
        className="grid w-full max-w-sm gap-4 rounded-[28px] bg-card p-6 shadow-pop"
      >
        <span className="grid h-12 w-12 place-items-center rounded-2xl bg-accent-soft text-accent-on-soft">
          <ShieldCheck size={22} aria-hidden />
        </span>
        <div className="grid gap-1">
          <h2 id="role-title" className="text-xl font-medium">
            {making ? t("Make {name} an admin?", { name: person.name }) : t("Remove {name} as admin?", { name: person.name })}
          </h2>
          <p className="text-sm text-muted">
            {making
              ? t("Admins can see everyone's accounts and entries, change passwords, delete accounts and change the site's settings.")
              : t("They'll go back to a regular account and lose access to the Admin page.")}
          </p>
        </div>
        <Field label={t("Your password")} htmlFor="role-password" hint={t("Type the password of the admin account you're signed in with to confirm.")}>
          <Input id="role-password" type="password" required autoFocus autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
        </Field>
        {error && (
          <p role="alert" className="rounded-2xl bg-danger-soft px-4 py-3 text-sm text-danger">
            {error}
          </p>
        )}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose}>
            {t("Cancel")}
          </Button>
          <Button type="submit" variant={making ? "primary" : "danger"} disabled={busy}>
            {busy ? t("Checking…") : making ? t("Make admin") : t("Remove admin")}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

function DeletePerson({ person }: { person: Profile }) {
  const { me, actions, notify } = useData();
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  if (person.id === me?.id) return null;

  async function remove() {
    setBusy(true);
    try {
      await actions.adminDeletePerson(person.id);
      notify(t("{name}'s account was deleted.", { name: person.name }));
    } catch (err) {
      notify((err as Error).message);
      setBusy(false);
      setAsking(false);
    }
  }

  if (!asking) {
    return (
      <Button variant="ghost" className="h-9 px-3 text-danger" onClick={() => setAsking(true)}>
        <Trash2 size={16} aria-hidden /> {t("Delete account")}
      </Button>
    );
  }
  return (
    <div role="alert" className="grid w-full gap-3 rounded-2xl bg-card p-4">
      <p className="text-sm">
        {t("Delete {name}'s account? Their entries, routes and own Mivtzoim are deleted too, and they can't sign in anymore. This can't be undone.", { name: person.name })}
      </p>
      <div className="flex gap-2">
        <Button variant="danger" disabled={busy} className="h-9 px-4" onClick={remove}>
          {t("Delete account")}
        </Button>
        <Button variant="ghost" className="h-9 px-3" onClick={() => setAsking(false)}>
          {t("Keep")}
        </Button>
      </div>
    </div>
  );
}

function SetPassword({ person }: { person: Profile }) {
  const { actions, notify } = useData();
  const [open, setOpen] = useState(false);
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [busy, setBusy] = useState(false);

  async function save(e: FormEvent) {
    e.preventDefault();
    if (pw !== pw2) return notify(t("The two passwords don't match."));
    setBusy(true);
    try {
      await actions.adminSetPassword(person.id, pw);
      notify(t("New password set for {name}. Tell them it, and they can sign in now.", { name: person.name }));
      setOpen(false);
      setPw("");
      setPw2("");
    } catch (err) {
      notify((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (!open) {
    return (
      <Button variant="tonal" className="h-9 justify-self-start px-4" onClick={() => setOpen(true)}>
        <KeyRound size={16} aria-hidden /> {t("Set a new password")}
      </Button>
    );
  }
  return (
    <form onSubmit={save} className="grid w-full gap-3 rounded-2xl bg-card p-4">
      <p className="text-sm">
        {person.username
          ? t("For when {name} forgot their password. Choose a new one, then tell them it along with their username ({username}).", { name: person.name, username: handle(person.username) })
          : t("For when {name} forgot their password. Choose a new one, then tell them it along with their username.", { name: person.name })}
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={t("New password")} htmlFor={`pw-${person.id}`}>
          <Input id={`pw-${person.id}`} type="text" autoComplete="off" required minLength={6} value={pw} onChange={(e) => setPw(e.target.value)} />
        </Field>
        <Field label={t("Type it again")} htmlFor={`pw2-${person.id}`}>
          <Input id={`pw2-${person.id}`} type="text" autoComplete="off" required minLength={6} value={pw2} onChange={(e) => setPw2(e.target.value)} />
        </Field>
      </div>
      <div className="flex gap-2">
        <Button type="submit" disabled={busy} className="h-9 px-4">
          {busy ? t("Saving…") : t("Save new password")}
        </Button>
        <Button variant="ghost" className="h-9 px-3" onClick={() => setOpen(false)}>
          {t("Cancel")}
        </Button>
      </div>
    </form>
  );
}

/**
 * The Owner: send this account a pop-up message for the next time they open the site, with a
 * button that takes them where they need to go (for example, to fill in their Chavrusas).
 */
function MessagePerson({ person }: { person: Profile }) {
  const { isOwner, data, actions, notify } = useData();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [go, setGo] = useState("");
  const [busy, setBusy] = useState(false);
  if (!isOwner) return null;
  const waiting = data.messages.filter((m) => m.user_id === person.id);
  const presets: [string, string][] = [
    ["Please add your Chavrusas' names (English and Hebrew, with mothers' names) so they go into the Duch.", "chavrusas"],
    ["Don't forget to log this week's Mivtzoim!", "home"],
    ["Please upload your photos from Mivtzoim this week.", "photos"],
  ];

  async function send(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await actions.sendMessage(person.id, text, go);
      notify(t("Message sent. {name} sees it next time they open the site.", { name: person.name }));
      setOpen(false);
      setText("");
      setGo("");
    } catch (err) {
      notify((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Button variant="tonal" className="h-9 px-4" onClick={() => setOpen(true)}>
        <Megaphone size={16} aria-hidden /> {t("Send a message")}
        {waiting.length > 0 && <Badge tone="accent">{waiting.length}</Badge>}
      </Button>
      {open && (
        <Modal onClose={() => setOpen(false)} blur>
          <form role="dialog" aria-modal="true" aria-labelledby="msg-title" onSubmit={send} onClick={(e) => e.stopPropagation()} className="grid w-full max-w-md gap-4 rounded-[28px] bg-card p-6 shadow-pop">
            <div>
              <h2 id="msg-title" className="text-xl font-medium">{t("Message {name}", { name: person.name })}</h2>
              <p className="text-sm text-muted">{t("It pops up the next time they open the site.")}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              {presets.map(([p, dest]) => (
                <button key={p} type="button" onClick={() => { setText(t(p)); setGo(dest); }} className="rounded-full border border-outline px-3 py-1.5 text-start text-sm hover:bg-ink/8">
                  {t(p).length > 42 ? t(p).slice(0, 40) + "…" : t(p)}
                </button>
              ))}
            </div>
            <Field label={t("Message")} htmlFor="msg-text">
              <Textarea id="msg-text" required rows={4} maxLength={500} value={text} onChange={(e) => setText(e.target.value)} placeholder={t("Write your message…")} />
            </Field>
            <Field label={t("Button that takes them to")} htmlFor="msg-go">
              <Select id="msg-go" value={go} onChange={(e) => setGo(e.target.value)}>
                {DESTINATIONS.map((d) => (
                  <option key={d.key} value={d.key}>{t(d.label)}</option>
                ))}
              </Select>
            </Field>
            {waiting.length > 0 && (
              <div className="grid gap-2 rounded-2xl bg-paper p-3">
                <p className="text-sm font-medium">{t("Not seen yet")}</p>
                {waiting.map((m) => (
                  <div key={m.id} className="flex items-start gap-2 text-sm">
                    <p className="min-w-0 flex-1 whitespace-pre-line">{m.text}</p>
                    <button type="button" onClick={() => actions.dismissMessage(m.id)} className="shrink-0 text-accent hover:underline">{t("Take back")}</button>
                  </div>
                ))}
              </div>
            )}
            <div className="flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setOpen(false)}>{t("Cancel")}</Button>
              <Button type="submit" disabled={busy || !text.trim()}>{busy ? t("Sending…") : t("Send")}</Button>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}

/** The Owner: let this account see the weekly report and fill in its numbers. Admins always can. */
function ReportAccess({ person }: { person: Profile }) {
  const { isOwner, reportViewers, actions, notify } = useData();
  const [busy, setBusy] = useState(false);
  if (!isOwner || person.role === "admin") return null;
  const allowed = reportViewers.includes(person.id);
  return (
    <label className="flex items-center gap-3 rounded-2xl bg-card px-4 py-3">
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-medium">Can use the weekly report</span>
        <span className="block text-xs text-muted">They can see it and fill in the numbers, nothing else. Admins always can.</span>
      </span>
      <input
        type="checkbox"
        role="switch"
        checked={allowed}
        disabled={busy}
        onChange={async (e) => {
          setBusy(true);
          try {
            await actions.setReportViewer(person.id, e.target.checked);
            notify(e.target.checked ? `${person.name} can now use the weekly report.` : `${person.name} can no longer use the weekly report.`);
          } catch (err) {
            notify((err as Error).message);
          } finally {
            setBusy(false);
          }
        }}
        className="switch"
      />
    </label>
  );
}

/**
 * The Owner: a picture that pops up for every account when they open the site, as many times as
 * chosen (or every time), until an end date if one is set.
 */
function PostersCard() {
  const { posters, actions, notify } = useData();
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [times, setTimes] = useState("3");
  const [starts, setStarts] = useState("");
  const [ends, setEnds] = useState("");
  const [busy, setBusy] = useState(false);
  const pick = (f: File | null) => {
    if (preview) URL.revokeObjectURL(preview);
    setFile(f);
    setPreview(f ? URL.createObjectURL(f) : null);
  };
  const [builtin, setBuiltin] = useState(false);
  async function publish(e: FormEvent) {
    e.preventDefault();
    if (!file && !builtin) return;
    setBusy(true);
    try {
      await actions.addPoster(builtin ? null : file, times === "every" ? null : Number(times), starts || null, ends || null);
      notify(starts && starts > today() ? `The poster is set. It starts showing on ${starts}.` : "The poster is up. Everyone sees it the next time they open the site.");
      pick(null);
      setBuiltin(false);
      setStarts("");
      setEnds("");
    } catch (err) {
      notify((err as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const list = [...posters].sort((a, b) => b.created_at.localeCompare(a.created_at));
  const howOften = (n: number | null) => (n == null ? "Every time they open the site" : n === 1 ? "Once per account" : `${n} times per account`);
  return (
    <Card>
      <CardTitle sub="A picture that pops up for everyone when they open the site.">Poster</CardTitle>
      <form onSubmit={publish} className="grid gap-3 px-6 pb-5">
        <div className="flex flex-wrap gap-2">
          <Chip selected={!builtin} onClick={() => setBuiltin(false)}>
            Your picture
          </Chip>
          <Chip selected={builtin} onClick={() => setBuiltin(true)}>
            &quot;Add photos&quot; reminder
          </Chip>
        </div>
        {builtin ? (
          <div className="flex items-center gap-3 rounded-2xl bg-sunken p-3 text-sm">
            <span className="grid h-16 w-12 shrink-0 place-items-center rounded-lg text-white" style={{ background: "linear-gradient(135deg, #106a7a, #9fd3dc)" }}>
              <ImagePlus size={20} aria-hidden />
            </span>
            <span className="text-muted">The built-in &quot;Bring the week to life&quot; card, with an Add photos button that opens their photo picker.</span>
          </div>
        ) : (
        <label className="grid cursor-pointer place-items-center overflow-hidden rounded-2xl border-2 border-dashed border-outline/60 bg-sunken p-3 text-sm text-muted">
          {preview ? <img src={preview} alt="" className="max-h-64 rounded-xl object-contain" /> : <span className="py-8">Tap to choose a picture</span>}
          <input type="file" accept="image/*" hidden onChange={(e) => pick(e.target.files?.[0] ?? null)} />
        </label>
        )}
        <div className="grid grid-cols-2 gap-3 [&>*]:min-w-0">
          <div className="col-span-2 grid">
          <Field label="Show it" htmlFor="poster-times">
            <Select id="poster-times" value={times} onChange={(e) => setTimes(e.target.value)}>
              <option value="1">Once</option>
              <option value="2">2 times</option>
              <option value="3">3 times</option>
              <option value="5">5 times</option>
              <option value="10">10 times</option>
              <option value="every">Every time</option>
            </Select>
          </Field>
          </div>
          <Field label="Starts (optional)" htmlFor="poster-starts">
            <Input id="poster-starts" type="date" value={starts} onChange={(e) => setStarts(e.target.value)} className="min-w-0 px-3 text-sm" />
          </Field>
          <Field label="Ends (optional)" htmlFor="poster-ends">
            <Input id="poster-ends" type="date" value={ends} onChange={(e) => setEnds(e.target.value)} className="min-w-0 px-3 text-sm" />
          </Field>
        </div>
        <p className="text-xs text-muted">Counted per account on each phone: once each time they open the site.</p>
        <Button type="submit" disabled={(!file && !builtin) || busy}>
          {busy ? "Uploading…" : "Put up the poster"}
        </Button>
      </form>
      {list.length > 0 && (
        <ul className={cx(listClass, "border-t border-line/60")}>
          {list.map((p) => {
            const day = today();
            const over = !!p.ends && p.ends < day;
            const later = !!p.starts && p.starts > day;
            return (
              <li key={p.id} className="flex items-center gap-3 px-6 py-3">
                {p.image_url === PHOTOS_PROMO ? (
                  <span className="grid h-16 w-12 shrink-0 place-items-center rounded-lg text-white" style={{ background: "linear-gradient(135deg, #106a7a, #9fd3dc)" }} title="Add photos reminder">
                    <ImagePlus size={20} aria-hidden />
                  </span>
                ) : (
                  <img src={p.image_url} alt="" className="h-16 w-12 shrink-0 rounded-lg object-cover" />
                )}
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-medium">{over ? "Ended" : !p.active ? "Paused" : later ? `Starts ${p.starts}` : "Showing"}</span>
                  <span className="block text-xs text-muted">
                    {howOften(p.times)}
                    {p.starts ? ` · from ${p.starts}` : ""}
                    {p.ends ? ` · until ${p.ends}` : ""}
                  </span>
                </span>
                <Button variant="secondary" className="h-9 px-3" onClick={() => actions.updatePoster(p.id, { active: !p.active })}>
                  {p.active ? "Pause" : "Show"}
                </Button>
                <IconButton aria-label="Delete poster" onClick={() => confirm("Delete this poster?") && actions.deletePoster(p.id)}>
                  <Trash2 size={18} />
                </IconButton>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}
