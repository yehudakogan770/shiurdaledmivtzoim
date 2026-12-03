"use client";

import { isLang, setLanguage, t, type Lang } from "./i18n";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { newId, newJoinCode, pickBackend, type Backend, type ChanukahTotals, type PersonPatch, type SavedAccount } from "./backend";
import { HDate } from "@hebcal/core";
import type {
  Activity,
  HiddenRange,
  LocationCard,
  Photo,
  Group,
  GroupMember,
  Location,
  PersonalCategory,
  Profile,
  SiteSettings,
  Route,
  RouteLocation,
  WeekAnswer,
  ReportItem,
  ReportCount,
  ReportViewer,
  ReportAccess,
  RosterName,
  Poster,
  ChanukahEntry,
} from "./types";
import { DEFAULT_SETTINGS, type SignUpInput } from "./types";
import { sendToDrive } from "./drive";
import { avatarPhoto, posterImage, printCopy } from "./photos";
import { today, weekOf } from "./dates";
import { parshaOfWeek } from "./parsha";
import { newVersionOnline } from "./install";
import { splitWeekAnswers, weekAnswerEntry } from "./week-answers";
import { orderByDistance } from "./route-order";
import { isMessage, messageEntry, readMessage, type Message } from "./messages";
import { isAdminIdentifier } from "./admin";
import { builtinDescription, builtinIcon, builtins, isBuiltinRow, type Builtin, type BuiltinType } from "./categories";

export type ChanukahInput = Omit<ChanukahEntry, "id" | "user_id" | "created_at">;

const NO_TOTALS: ChanukahTotals = { lit: 0, people: 0, given: 0 };

/** Totals worked out from entries, where the database can't do it (and for test entries). */
export function sumChanukah(rows: ChanukahEntry[]): ChanukahTotals {
  return rows.reduce(
    (t, e) => ({ lit: t.lit + e.menorahs.length, people: t.people + e.menorahs.reduce((a, n) => a + (Number(n) || 0), 0), given: t.given + (Number(e.given_out) || 0) }),
    { ...NO_TOTALS },
  );
}

export interface AppData {
  groups: Group[];
  members: GroupMember[];
  routes: Route[];
  locations: Location[];
  stops: RouteLocation[];
  categories: PersonalCategory[];
  activity: Activity[];
  /** The week's question on Home (did you go on Mivtzoim, who went), for this account. */
  weeks: WeekAnswer[];
  /** Messages from the Owner: to this account, or to everyone for the Owner. */
  messages: Message[];
  names: Record<string, string>;
}

const EMPTY: AppData = {
  groups: [],
  members: [],
  routes: [],
  locations: [],
  stops: [],
  categories: [],
  activity: [],
  weeks: [],
  messages: [],
  names: {},
};

/** A place on a route, with the details from its business card. */
export interface StopInput {
  name: string;
  address?: string;
  type?: string;
  notes?: string;
  contact?: string;
  phone?: string;
  email?: string;
  website?: string;
  /** A new card picture, or null to remove it; left out keeps the one there. */
  card?: Blob | null;
}

export interface LogInput {
  category_type: Activity["category_type"];
  personal_category_id?: string | null;
  quantity: number;
  notes?: string;
  activity_date?: string;
  group_id?: string | null;
  route_id?: string | null;
  location_id?: string | null;
  /** The Owner logging for someone else (the account desk); otherwise the signed-in person. */
  user_id?: string;
}

interface DataContextValue {
  status: "loading" | "ready" | "error";
  error: string | null;
  backend: Backend | null;
  me: Profile | null;
  /** Nobody is signed in: the site shows a blank sample and nothing can be saved. */
  guest: boolean;
  data: AppData;
  /** Rows visible to me after applying membership rules (needed for shared stores). */
  mine: {
    groups: Group[];
    routes: Route[];
    activity: Activity[];
    categories: PersonalCategory[];
  };
  /** Categories an admin offers to everyone. */
  shared: PersonalCategory[];
  /** Tefillin and Shabbos Candles, with any admin renames, hiding or removal. */
  builtins: Builtin[];
  settings: SiteSettings;
  isAdmin: boolean;
  /** Hiding and bringing back by week is set up (database update 009 was run). */
  weeklyHiding: boolean;
  /** The site's main account (sdmivtzoim87@gmail.com): it runs the site and edits it right on the pages. */
  isOwner: boolean;
  /** Everyone's photos, newest first; seen by everyone, even without an account. */
  photos: Photo[];
  /** Business card details by place, for this account's own places (all of them for the Owner). */
  cards: Record<string, LocationCard>;
  /** Admins, and accounts the Owner allowed: can open the weekly report and fill in its numbers. */
  canSeeReport: boolean;
  /** The weekly report's items and numbers; null until database update 016 is run (or not allowed). */
  report: { items: ReportItem[]; counts: ReportCount[] } | null;
  /** The Shiur Daled names list; empty when it isn't set up, and then names are typed in freely. */
  roster: RosterName[];
  /** The Owner: the accounts allowed to see the weekly report (besides admins). */
  reportViewers: string[];
  /** What this account may do on the weekly report. */
  reportAccess: ReportAccess;
  /** The Owner: each allowed account's level. */
  reportAccessOf: Record<string, ReportAccess>;
  /** The Owner's posters (empty until database update 017 is run). */
  posters: Poster[];
  /**
   * Chanukah entries: this account's own (all of them for the Owner). null until database
   * update 019 is run.
   */
  chanukah: ChanukahEntry[] | null;
  /** The shiur's Chanukah totals for this year, test entries left out. */
  chanukahTotals: ChanukahTotals;
  /** The Owner, and accounts the Owner picked, can use Chanukah test mode. */
  canTestChanukah: boolean;
  /** The Owner: the accounts allowed to test Chanukah. */
  chanukahTesters: string[];
  /** Every account; filled in for admins only. */
  people: Profile[];
  toast: string | null;
  notify(message: string): void;
  /** Someone not signed in tried to add or change something: show the sign-in pop-up. */
  signInAsked: boolean;
  askSignIn(): void;
  closeSignIn(): void;
  refresh(): Promise<void>;
  auth: {
    /** The accounts signed in on this device, to switch between (empty where not available). */
    savedAccounts(): Promise<SavedAccount[]>;
    /** Sign in to another account too, and switch to it; the one in use stays signed in. */
    addAccount(username: string, password: string): Promise<void>;
    switchAccount(userId: string): Promise<void>;
    forgetAccount(userId: string): Promise<void>;
    signIn(username: string, password: string): Promise<void>;
    signUp(input: SignUpInput): Promise<{ needsConfirmation: boolean }>;
    requestPasswordReset(email: string): Promise<void>;
    updatePassword(password: string): Promise<void>;
    /** true while someone who arrived from a reset link is choosing a new password. */
    recovering: boolean;
    finishRecovery(): void;
    signOut(): Promise<void>;
    updateProfile(name: string, partners: string[]): Promise<void>;
    /** Set or remove this account's profile photo (any picture; it's made small and square here). */
    setAvatar(photo: Blob | null): Promise<void>;
    /** Show the site in this language, and keep it with the account. */
    setLanguage(language: Lang): Promise<void>;
    changeUsername(username: string): Promise<void>;
    changeEmail(email: string): Promise<{ needsConfirmation: boolean }>;
    /** Throws unless this is the signed-in person's current password. */
    verifyPassword(password: string): Promise<void>;
    /** Checks the current password, then sets the new one. */
    changePassword(current: string, next: string): Promise<void>;
  };
  actions: {
    log(input: LogInput): Promise<void>;
    deleteActivity(id: string): Promise<void>;
    /** Answer the week's question: did this route go on Mivtzoim, and who went. */
    answerWeek(week: string, answer: { went: boolean; people: string[] }): Promise<void>;
    /** The Owner: send someone a pop-up message, with a button to a page (or none). */
    sendMessage(userId: string, text: string, go: string): Promise<void>;
    /** Close a message: the person who got it ("OK"), or the Owner taking it back. */
    dismissMessage(id: string): Promise<void>;
    /** Fix an entry: how many, which day, notes (0 deletes it). */
    updateActivity(id: string, patch: { quantity: number; activity_date: string; notes: string }): Promise<void>;
    /** Change how many an entry counts; 0 deletes it. */
    setActivityQuantity(id: string, quantity: number): Promise<void>;
    createGroup(name: string): Promise<Group>;
    joinGroup(code: string): Promise<string>;
    leaveGroup(groupId: string): Promise<void>;
    deleteGroup(groupId: string): Promise<void>;
    createRoute(input: { name: string; description?: string; group_id: string | null; stops: StopInput[] }): Promise<Route>;
    deleteRoute(routeId: string): Promise<void>;
    /** `forUser`: the Owner adding it at the account desk for that account. */
    addStop(routeId: string, stop: StopInput, forUser?: string): Promise<void>;
    /** The Owner, at the account desk: a first route for an account that has none. */
    createRouteFor(userId: string, name: string): Promise<Route>;
    removeStop(stopId: string): Promise<void>;
    toggleStop(stop: RouteLocation): Promise<void>;
    resetRoute(routeId: string): Promise<void>;
    updateRoute(routeId: string, patch: { name: string; description: string }): Promise<void>;
    /** Change a stop's place: its name, address, type, notes and card details. */
    updateStop(locationId: string, stop: StopInput): Promise<void>;
    /** Put a route's stops in order: from Crown Heights, closest stop next. */
    sortStops(routeId: string): Promise<void>;
    /** Move a stop one place up or down on its route. */
    moveStop(stopId: string, by: -1 | 1): Promise<void>;
    addCategory(name: string, description?: string, shared?: boolean, icon?: string): Promise<void>;
    archiveCategory(id: string, archived: boolean): Promise<void>;
    /** Admins: the weeks a mivtza for everyone is hidden in (built-in type or category id). */
    setHiddenWeeks(key: string, ranges: HiddenRange[]): Promise<void>;
    deleteCategory(id: string): Promise<void>;
    /** Admins: delete a mivtza for everyone together with all of its entries in everyone's history. */
    deleteMivtzaEverywhere(key: string): Promise<void>;
    updateCategory(id: string, name: string, description: string, icon?: string): Promise<void>;
    /** Admins: rename, hide or remove Tefillin or Shabbos Candles for everyone. */
    updateBuiltin(type: BuiltinType, patch: { name?: string; hidden?: boolean; removed?: boolean }): Promise<void>;
    /** Admins: the new front-page order, as mivtza keys (built-in type or category id). */
    reorderMivtzoim(keys: string[]): Promise<void>;
    saveSettings(settings: SiteSettings): Promise<void>;
    setRole(userId: string, role: "user" | "admin"): Promise<void>;
    adminSetPassword(userId: string, password: string): Promise<void>;
    adminUpdatePerson(userId: string, patch: PersonPatch): Promise<void>;
    adminDeletePerson(userId: string): Promise<void>;
    /** The Owner: make a ready-to-use account for someone, staying signed in. */
    ownerCreateAccount(input: SignUpInput): Promise<void>;
    /** Share photos (already made smaller); reports how many are done as they go. */
    uploadPhotos(photos: { full: Blob; thumb: Blob; width: number; height: number; color?: string; source?: Blob }[], onProgress?: (done: number) => void): Promise<void>;
    /** The person who shared it, or an admin. */
    deletePhoto(id: string): Promise<void>;
    /** The Owner: let an account see the weekly report, or stop it. */
    setReportViewer(userId: string, allowed: boolean): Promise<void>;
    /** The Owner: put up a poster (any picture; it's made smaller here). */
    /** `picture` null puts up the built-in "Add photos" card instead of an uploaded picture. */
    addPoster(picture: Blob | null, times: number | null, starts: string | null, ends: string | null): Promise<void>;
    updatePoster(id: string, patch: Partial<Pick<Poster, "active" | "times" | "starts" | "ends">>): Promise<void>;
    deletePoster(id: string): Promise<void>;
    /** Save a Chanukah stop (new, or a change to one by its id). */
    saveChanukah(entry: ChanukahInput, id?: string): Promise<void>;
    deleteChanukah(id: string): Promise<void>;
    /** Test mode was turned off: delete this account's test entries. */
    deleteChanukahTests(): Promise<void>;
    /** The Owner: let an account test Chanukah, or stop it. */
    setChanukahTester(userId: string, allowed: boolean): Promise<void>;
    /** Admins: the Shiur Daled names list. */
    addRosterName(yeshiva: string, last: string, first: string): Promise<void>;
    updateRosterName(id: string, patch: { yeshiva: string; last_name: string; first_name: string }): Promise<void>;
    removeRosterName(id: string): Promise<void>;
    /** The Owner: what an account on the weekly report may do. */
    setReportAccess(userId: string, access: ReportAccess): Promise<void>;
    /** The weekly report's items (the Owner, admins, and accounts allowed to change them). */
    addReportItem(name: string): Promise<void>;
    renameReportItem(id: string, name: string): Promise<void>;
    moveReportItem(id: string, by: -1 | 1): Promise<void>;
    removeReportItem(id: string): Promise<void>;
    /** Fill in an item's numbers for a week (empty clears a number). */
    setReportCount(itemId: string, week: string, patch: { sold?: number | null; needed?: number | null }): Promise<void>;
  };
}

/**
 * What someone without an account sees when they tap anything that would save. Kept in English
 * (it's the dictionary key): show it with t(GUEST_MESSAGE).
 */
export const GUEST_MESSAGE = "Sign in to save this.";

/** The same functions, except each one only asks them to sign in and changes nothing. */
function sampleOnly<T extends object>(fns: T, ask: () => void): T {
  const blocked = {} as T;
  for (const k of Object.keys(fns) as (keyof T)[])
    (blocked as Record<keyof T, unknown>)[k] = () => {
      ask();
      return Promise.reject(new Error(t(GUEST_MESSAGE)));
    };
  return blocked;
}

const DataContext = createContext<DataContextValue | null>(null);

export function useData() {
  const ctx = useContext(DataContext);
  if (!ctx) throw new Error("useData must be used inside DataProvider");
  return ctx;
}

export function DataProvider({ children }: { children: ReactNode }) {
  const [backend, setBackend] = useState<Backend | null>(null);
  const [status, setStatus] = useState<DataContextValue["status"]>("loading");
  const [error, setError] = useState<string | null>(null);
  const [me, setMe] = useState<Profile | null>(null);
  const [data, setData] = useState<AppData>(EMPTY);
  const [settings, setSettings] = useState<SiteSettings>(DEFAULT_SETTINGS);
  const [people, setPeople] = useState<Profile[]>([]);
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [cards, setCards] = useState<Record<string, LocationCard>>({});
  // Who may see the weekly report: rows of report_viewers (empty until database update 016 is run).
  const [viewerRows, setViewerRows] = useState<ReportViewer[]>([]);
  // The Shiur Daled names list (database update 023). Empty until it's run: then names are typed in, as before.
  const [roster, setRoster] = useState<RosterName[]>([]);
  const [report, setReport] = useState<DataContextValue["report"]>(null);
  const [posters, setPosters] = useState<Poster[]>([]);
  const [chanukah, setChanukah] = useState<ChanukahEntry[] | null>(null);
  const [chanukahTotals, setChanukahTotals] = useState<ChanukahTotals>(NO_TOTALS);
  const [testerRows, setTesterRows] = useState<{ id: string; user_id: string }[]>([]);
  const [recovering, setRecovering] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Quick changes (add, −/+, delete, check off a stop) show on screen at once and
  // are saved in the background, one after another, in the order they were made.
  const saveQueue = useRef<Promise<void>>(Promise.resolve());
  const unsaved = useRef(0);
  /** A background save failed: reload once everything still waiting has been saved. */
  const failedSave = useRef(false);
  const savedIds = useRef(new Map<string, string>());

  const [signInAsked, setSignInAsked] = useState(false);
  const askSignIn = useCallback(() => setSignInAsked(true), []);
  const closeSignIn = useCallback(() => setSignInAsked(false), []);

  const notify = useCallback((message: string) => {
    // Messages are translated when made; this also catches English ones passed through (like errors).
    // "Sign in to save" isn't shown: the sign-in pop-up already says it.
    if (t(message).includes(t(GUEST_MESSAGE))) return;
    setToast(t(message));
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 3200);
  }, []);

  const load = useCallback(async (b: Backend) => {
    // Someone signed in on this phone: ask for their Mivtzoim at the same time as their account,
    // not after it, so the site opens one wait sooner.
    const signedIn = b.signedIn ? await b.signedIn().catch(() => true) : true;
    const lists = signedIn
      ? Promise.all([
          b.list("groups"),
          b.list("group_members"),
          b.list("routes"),
          b.list("locations"),
          b.list("route_locations"),
          b.list("personal_categories"),
          b.list("mivtzoim_activity"),
        ])
      : null;
    // Not used if the sign-in turns out to have ended; that mustn't show up as an error.
    lists?.catch(() => {});
    const [user, saved] = await Promise.all([b.currentUser(), b.getSettings().catch(() => ({}))]);
    const merged = { ...DEFAULT_SETTINGS };
    for (const [k, v] of Object.entries(saved)) if (typeof v === "string" && (v || k === "announcement")) merged[k as keyof SiteSettings] = v;
    setSettings(merged);
    setMe(user);
    // The account's language (chosen at sign-up or on Profile) follows it to any phone.
    // The Owner's account is always in English.
    if (user && (isAdminIdentifier(user.email) || isAdminIdentifier(user.username))) setLanguage("en");
    else if (user && isLang(user.language)) setLanguage(user.language);
    // Photos are for everyone, signed in or not.
    if (b.listPhotos) b.listPhotos().then(setPhotos, () => {});
    if (!user) setCards({});
    else if (b.listCards) b.listCards().then((list) => setCards(Object.fromEntries(list.map((c) => [c.location_id, c]))), () => {});
    // The names list is needed before signing in too, for the sign-up form.
    b.list("roster").then(setRoster, () => setRoster([]));
    if (!user) {
      // The sample: nothing logged, but the same mivtzoim everyone has.
      const categories = b.sharedMivtzoim ? await b.sharedMivtzoim().catch(() => []) : [];
      setData({ ...EMPTY, categories });
      setPeople([]);
      return;
    }
    const [everyone, [groups, members, routes, locations, stops, categories, entries]] = await Promise.all([
      user.role === "admin" ? b.listPeople().catch(() => [] as Profile[]) : Promise.resolve([] as Profile[]),
      lists ??
        Promise.all([
          b.list("groups"),
          b.list("group_members"),
          b.list("routes"),
          b.list("locations"),
          b.list("route_locations"),
          b.list("personal_categories"),
          b.list("mivtzoim_activity"),
        ]),
    ]);
    // The week's question and the Owner's messages are saved among the entries; take those out so they're never counted.
    const messages = entries.filter(isMessage).map(readMessage).filter((m): m is Message => !!m);
    const { activity, weeks } = splitWeekAnswers(entries.filter((a) => !isMessage(a)));
    const ids = new Set<string>([user.id]);
    members.forEach((m) => ids.add(m.user_id));
    activity.forEach((a) => ids.add(a.user_id));
    everyone.forEach((p) => ids.add(p.id));
    const names = await b.names([...ids]);
    names[user.id] = user.name || names[user.id];
    setPeople(everyone);
    b.list("posters").then(setPosters, () => setPosters([]));
    // Chanukah (database update 019): entries, totals, and who may test it.
    const chanukahYear = new HDate(new Date()).getFullYear();
    b.list("chanukah_entries").then(
      (rows) => {
        if (unsaved.current > 0) return;
        const clean = rows.map((r) => ({ ...r, people: Array.isArray(r.people) ? r.people : [], menorahs: Array.isArray(r.menorahs) ? r.menorahs.map(Number) : [] }));
        setChanukah(clean);
        // Where the database can add up everyone's entries, it does; otherwise these are everyone's already.
        const ownTotals = () => setChanukahTotals(sumChanukah(clean.filter((r) => r.year === chanukahYear && !r.is_test)));
        if (b.chanukahTotals) b.chanukahTotals(chanukahYear).then((tot) => (tot ? setChanukahTotals(tot) : ownTotals()), ownTotals);
        else ownTotals();
      },
      () => setChanukah(null),
    );
    b.list("chanukah_testers").then(setTesterRows, () => setTesterRows([]));
    // The Owner sees every row; anyone else only their own (the database decides).
    b.list("report_viewers").then(
      (rows) => {
        setViewerRows(rows);
        // The report's items and numbers, for those who may see them (the database refuses everyone else).
        if (user.role !== "admin" && !rows.some((v) => v.user_id === user.id)) return setReport(null);
        // A number still being saved would be wiped off the screen by older data, so wait for it.
        if (unsaved.current > 0) return;
        Promise.all([b.list("report_items"), b.list("report_counts")]).then(([items, counts]) => setReport({ items, counts }), () => setReport(null));
      },
      () => {
        setViewerRows([]);
        setReport(null);
      },
    );
    setData({ groups, members, routes, locations, stops, categories, activity, weeks, messages, names });
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const b = await pickBackend();
        if (cancelled) return;
        b.onPasswordRecovery(() => setRecovering(true));
        setBackend(b);
        await load(b);
        if (!cancelled) setStatus("ready");
      } catch (e) {
        if (!cancelled) {
          setError((e as Error).message);
          setStatus("error");
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [load]);

  // Another tab (or the home-screen app sharing this browser) switched accounts or signed out:
  // reload, so this tab never shows one account while saving as another.
  useEffect(() => {
    if (backend?.kind !== "supabase") return;
    const onStorage = (e: StorageEvent) => {
      if (!e.key || !/^sb-.*-auth-token$/.test(e.key)) return;
      let user: string | null = null;
      try {
        user = e.newValue ? JSON.parse(e.newValue)?.user?.id ?? null : null;
      } catch {
        user = null;
      }
      if (user !== (me?.id ?? null)) window.location.reload();
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [backend, me?.id]);

  // Pick up other people's changes when the tab comes back into view.
  useEffect(() => {
    if (!backend) return;
    let hiddenAt = 0;
    const onVisible = async () => {
      if (document.visibilityState === "hidden") hiddenAt = Date.now();
      if (document.visibilityState !== "visible" || unsaved.current > 0) return;
      // Coming back after a moment (a quick look at WhatsApp) changes nothing: no reload, no jump.
      if (Date.now() - hiddenAt < 60_000) return;
      // A newer version of the site went live while this was in the background: load it.
      if (await newVersionOnline()) return window.location.reload();
      load(backend).catch(() => {});
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [backend, load]);

  const refresh = useCallback(async () => {
    if (backend) await load(backend);
  }, [backend, load]);

  const mine = useMemo(() => {
    if (!me) return { groups: [], routes: [], activity: [], categories: [] };
    const myGroupIds = new Set(data.members.filter((m) => m.user_id === me.id).map((m) => m.group_id));
    const groups = data.groups.filter((g) => myGroupIds.has(g.id));
    const routes = data.routes.filter((r) => r.created_by === me.id || (r.group_id && myGroupIds.has(r.group_id)));
    const activity = data.activity.filter((a) => a.user_id === me.id);
    const categories = data.categories.filter((c) => c.user_id === me.id && !c.shared);
    return { groups, routes, activity, categories };
  }, [data, me]);

  const value = useMemo<DataContextValue>(() => {
    const b = backend!;
    const uid = () => {
      if (!me) throw new Error(t("Please sign in first."));
      return me.id;
    };
    // A card that didn't save: said after the page's own "saved" message, so it isn't covered up.
    let cardTrouble: string | null = null;
    const run = async <T,>(work: () => Promise<T>): Promise<T> => {
      cardTrouble = null;
      // Quick taps (a square, a stop's check mark) save in the background. Let them finish first,
      // and again before reloading, so the reload can't bring back the screen from before the tap.
      await saveQueue.current;
      const result = await work();
      await saveQueue.current;
      await load(b);
      const trouble = cardTrouble;
      if (trouble) setTimeout(() => notify(trouble), 0);
      return result;
    };
    /** A route stop with its place's address, for putting stops in distance order. */
    const withAddress = (x: RouteLocation) => ({ ...x, address: data.locations.find((l) => l.id === x.location_id)?.address ?? null });
    const inDistanceOrder = async (list: RouteLocation[]) => {
      const sorted = await orderByDistance(list.map(withAddress));
      return sorted.every((x, i) => x.id === list[i].id);
    };
    /** Numbers the stops 0, 1, 2… in this order, changing only the ones that moved. */
    const saveOrder = async (list: { id: string; position: number }[]) => {
      for (const [position, x] of list.entries()) if (x.position !== position) await b.update("route_locations", x.id, { position });
    };
    /**
     * Saves a place's business card details, when there are any (or there were before). If that
     * fails (say, database update 012 isn't run yet), the place itself is still saved, and it says
     * so instead of stopping the rest.
     */
    const saveCardFor = async (locationId: string, owner: string, s: StopInput) => {
      const fields = { contact: s.contact?.trim() || null, phone: s.phone?.trim() || null, email: s.email?.trim() || null, website: s.website?.trim() || null };
      const hasAny = Object.values(fields).some(Boolean) || s.card;
      if (!b.saveCard || (!hasAny && !cards[locationId])) return;
      try {
        await b.saveCard({ location_id: locationId, user_id: owner, ...fields }, s.card);
      } catch (e) {
        cardTrouble = t("Saved, but not the card details (phone, email, card picture). {reason}", { reason: t((e as Error).message) });
      }
    };
    /** Save in the background after the screen already changed; on failure, reload what's really saved. */
    // The shiur's Chanukah totals after a change: from the database where it adds up everyone's, else from the entries here.
    const refreshChanukahTotals = (rows: ChanukahEntry[]) => {
      const year = new HDate(new Date()).getFullYear();
      const local = () => setChanukahTotals(sumChanukah(rows.filter((r) => r.year === year && !r.is_test)));
      if (b.chanukahTotals) b.chanukahTotals(year).then((tot) => (tot ? setChanukahTotals(tot) : local()), local);
      else local();
    };
    const saveLater = (job: () => Promise<void>) => {
      unsaved.current++;
      saveQueue.current = saveQueue.current
        .then(job)
        .catch((e: Error) => {
          notify(t("That didn't save: {reason}", { reason: t(e.message) }));
          failedSave.current = true;
        })
        .finally(async () => {
          unsaved.current--;
          // After a failed save, reload what's really saved, but only once the taps still waiting
          // behind it are saved too; reloading sooner would wipe them off the screen.
          if (unsaved.current === 0 && failedSave.current) {
            failedSave.current = false;
            await load(b).catch(() => {});
          }
        });
    };
    /**
     * The fields for the weeks a row is hidden in. "Never" and "every week" work with the status
     * alone; anything by week needs database update 009 (hidden_weeks), sent only when needed or
     * when the database already has it.
     */
    const hideFields = (row: PersonalCategory | null | undefined, ranges: HiddenRange[]) => {
      const all = ranges.length === 1 && !ranges[0].from && !ranges[0].to;
      const fields: Partial<PersonalCategory> = { status: ranges.some((r) => !r.to) ? "archived" : "active" };
      if (ranges.length > 0 && !all) fields.hidden_weeks = ranges;
      else if (row && "hidden_weeks" in row) fields.hidden_weeks = null;
      return fields;
    };
    const needs009 = (e: Error) => {
      throw new Error(e.message.includes("hidden_weeks") ? t("To hide or bring back by week, run database update 009 in Supabase first.") : e.message);
    };
    /** Rows added a moment ago have a temporary id until the server gives them their real one. */
    const realId = (id: string) => savedIds.current.get(id) ?? id;
    const patchActivity = (fn: (rows: Activity[]) => Activity[]) => setData((d) => ({ ...d, activity: fn(d.activity) }));
    const removeActivity = (id: string) => {
      patchActivity((rows) => rows.filter((a) => a.id !== id));
      saveLater(() => b.remove("mivtzoim_activity", realId(id)));
    };

    const guest = status === "ready" && !me && !!backend?.hasAuth;
    const value: DataContextValue = {
      status,
      error,
      backend,
      me,
      guest,
      data,
      mine,
      shared: data.categories.filter((c) => c.shared && !isBuiltinRow(c)),
      builtins: builtins(data.categories),
      settings,
      isAdmin: me?.role === "admin",
      isOwner: isAdminIdentifier(me?.email) || isAdminIdentifier(me?.username),
      // Once update 009 is run, every item row comes back with a hidden_weeks field.
      weeklyHiding: backend?.kind !== "supabase" || data.categories.some((c) => "hidden_weeks" in c),
      people,
      photos,
      cards,
      canSeeReport: me?.role === "admin" || viewerRows.some((v) => v.user_id === me?.id),
      roster,
      reportViewers: viewerRows.map((v) => v.user_id),
      reportAccess: me?.role === "admin" ? "edit" : (viewerRows.find((v) => v.user_id === me?.id)?.access ?? "fill"),
      reportAccessOf: Object.fromEntries(viewerRows.map((v) => [v.user_id, v.access ?? "fill"])),
      report,
      posters,
      chanukah,
      chanukahTotals,
      canTestChanukah: isAdminIdentifier(me?.email) || isAdminIdentifier(me?.username) || testerRows.some((r) => r.user_id === me?.id),
      chanukahTesters: testerRows.map((r) => r.user_id),
      toast,
      notify,
      signInAsked,
      askSignIn,
      closeSignIn,
      refresh,
      auth: {
        savedAccounts: async () => (b.savedAccounts ? b.savedAccounts() : []),
        // Changes still saving belong to the account in use, so they finish before switching.
        addAccount: (username, password) =>
          run(async () => {
            if (!b.addAccount) throw new Error(t("Switching accounts isn't available here."));
            await saveQueue.current;
            await b.addAccount(username, password);
          }),
        switchAccount: (userId) =>
          run(async () => {
            if (!b.switchAccount) throw new Error(t("Switching accounts isn't available here."));
            await saveQueue.current;
            await b.switchAccount(userId);
          }),
        forgetAccount: async (userId) => {
          await b.forgetAccount?.(userId);
        },
        signIn: (username, password) => run(() => b.signIn(username, password)),
        signUp: (input) => run(() => b.signUp(input)),
        requestPasswordReset: (email) => b.requestPasswordReset(email),
        updatePassword: (password) => b.updatePassword(password),
        recovering,
        finishRecovery: () => setRecovering(false),
        // Taps still saving belong to this account: let them finish before signing out.
        signOut: () =>
          run(async () => {
            await saveQueue.current;
            await b.signOut();
          }),
        updateProfile: (name, partners) => run(() => b.updateProfile({ name, partners })),
        setAvatar: async (photo) => {
          if (!b.setAvatar) throw new Error(t("Profile photos aren't available here."));
          const url = await b.setAvatar(photo ? await avatarPhoto(photo) : null);
          setMe((m) => (m ? { ...m, avatar_url: url } : m));
        },
        setLanguage: async (language) => {
          setLanguage(language);
          if (b.setLanguage) await b.setLanguage(language);
          setMe((m) => (m ? { ...m, language } : m));
        },
        changeUsername: (username) => run(() => b.changeUsername(username)),
        changeEmail: (email) => run(() => b.changeEmail(email)),
        verifyPassword: (password) => b.verifyPassword(password),
        changePassword: async (current, next) => {
          await b.verifyPassword(current);
          await b.updatePassword(next);
        },
      },
      actions: {
        log: async (input) => {
          const row = {
            user_id: input.user_id ?? uid(),
            category_type: input.category_type,
            personal_category_id: input.category_type === "personal" ? input.personal_category_id ?? null : null,
            quantity: Math.max(0, Math.round(input.quantity)),
            notes: input.notes?.trim() || null,
            activity_date: input.activity_date || today(),
            group_id: input.group_id ?? null,
            route_id: input.route_id ?? null,
            location_id: input.location_id ?? null,
          };
          const tempId = `new-${newId()}`;
          patchActivity((rows) => [...rows, { ...row, id: tempId, created_at: new Date().toISOString() }]);
          saveLater(async () => {
            const saved = await b.insert("mivtzoim_activity", row);
            savedIds.current.set(tempId, saved.id);
            // Keep what's on screen (it may have been changed meanwhile); just take the real id.
            patchActivity((rows) => rows.map((x) => (x.id === tempId ? { ...x, id: saved.id, created_at: saved.created_at } : x)));
          });
        },
        deleteActivity: async (id) => removeActivity(id),
        sendMessage: (userId, text, go) =>
          run(async () => {
            if (!text.trim()) throw new Error(t("Write a message first."));
            await b.insert("mivtzoim_activity", messageEntry(userId, text, go, today())).catch((e: Error) => {
              throw new Error(e.message.includes("row-level security") ? t("To send messages, run database update 014 in Supabase first.") : e.message);
            });
          }),
        dismissMessage: async (id) => {
          setData((d) => ({ ...d, messages: d.messages.filter((m) => m.id !== id) }));
          saveLater(() => b.remove("mivtzoim_activity", id));
        },
        answerWeek: async (week, answer) => {
          const user_id = uid();
          const fields = { went: answer.went, people: answer.went ? answer.people : [] };
          const entry = weekAnswerEntry(user_id, week, fields);
          const existing = data.weeks.find((w) => w.user_id === user_id && w.week === week);
          if (existing) {
            setData((d) => ({ ...d, weeks: d.weeks.map((w) => (w.id === existing.id ? { ...w, ...fields } : w)) }));
            saveLater(() => b.update("mivtzoim_activity", realId(existing.id), { notes: entry.notes }));
            return;
          }
          const tempId = `new-${newId()}`;
          setData((d) => ({ ...d, weeks: [...d.weeks, { id: tempId, user_id, week, ...fields, created_at: new Date().toISOString() }] }));
          saveLater(async () => {
            const saved = await b.insert("mivtzoim_activity", entry);
            savedIds.current.set(tempId, saved.id);
            setData((d) => ({ ...d, weeks: d.weeks.map((w) => (w.id === tempId ? { ...w, id: saved.id } : w)) }));
          });
        },
        updateActivity: async (id, patch) => {
          if (patch.quantity <= 0) return removeActivity(id);
          if (!/^\d{4}-\d{2}-\d{2}$/.test(patch.activity_date)) throw new Error(t("Pick a date."));
          const fields = { quantity: Math.round(patch.quantity), activity_date: patch.activity_date, notes: patch.notes.trim() || null };
          patchActivity((rows) => rows.map((x) => (x.id === id ? { ...x, ...fields } : x)));
          saveLater(() => b.update("mivtzoim_activity", realId(id), fields));
        },
        setActivityQuantity: async (id, quantity) => {
          if (quantity <= 0) return removeActivity(id);
          const q = Math.round(quantity);
          patchActivity((rows) => rows.map((x) => (x.id === id ? { ...x, quantity: q } : x)));
          saveLater(() => b.update("mivtzoim_activity", realId(id), { quantity: q }));
        },
        createGroup: (name) =>
          run(async () => {
            const g = await b.insert("groups", { name: name.trim(), join_code: newJoinCode(), created_by: uid() });
            // Supabase adds the owner with a database trigger.
            if (b.kind !== "supabase") {
              await b.insert("group_members", {
                id: `${g.id}__${uid()}`,
                group_id: g.id,
                user_id: uid(),
                member_role: "owner",
                joined_at: new Date().toISOString(),
              });
            }
            return g;
          }),
        joinGroup: (code) => run(() => b.joinGroup(code)),
        leaveGroup: (groupId) =>
          run(async () => {
            const m = data.members.find((x) => x.group_id === groupId && x.user_id === uid());
            if (m) await b.remove("group_members", m.id);
          }),
        deleteGroup: (groupId) =>
          run(async () => {
            if (b.kind !== "supabase") {
              for (const m of data.members.filter((x) => x.group_id === groupId)) await b.remove("group_members", m.id);
              for (const r of data.routes.filter((x) => x.group_id === groupId)) await b.update("routes", r.id, { group_id: null });
            }
            await b.remove("groups", groupId);
          }),
        createRoute: (input) =>
          run(async () => {
            const route = await b.insert("routes", {
              name: input.name.trim(),
              description: input.description?.trim() || null,
              group_id: input.group_id,
              created_by: uid(),
            });
            let position = 0;
            // New routes start in order: from Crown Heights, closest stop next.
            for (const s of await orderByDistance(input.stops)) {
              const loc = await b.insert("locations", {
                name: s.name.trim(),
                address: s.address?.trim() || null,
                type: s.type || null,
                notes: s.notes?.trim() || null,
                created_by: uid(),
              });
              await b.insert("route_locations", { route_id: route.id, location_id: loc.id, position: position++, completed: false });
              await saveCardFor(loc.id, uid(), s);
            }
            return route;
          }),
        deleteRoute: (routeId) =>
          run(async () => {
            if (b.kind !== "supabase") {
              for (const s of data.stops.filter((x) => x.route_id === routeId)) await b.remove("route_locations", s.id);
            }
            await b.remove("routes", routeId);
          }),
        createRouteFor: (userId, name) =>
          run(async () => {
            // The database lets an account make only its own routes, so the Owner makes it and then hands it over.
            const route = await b.insert("routes", { name: name.trim() || t("My route"), description: null, group_id: null, created_by: uid() });
            if (userId !== uid()) await b.update("routes", route.id, { created_by: userId });
            return { ...route, created_by: userId };
          }),
        addStop: (routeId, s, forUser) =>
          run(async () => {
            const loc = await b.insert("locations", {
              name: s.name.trim(),
              address: s.address?.trim() || null,
              type: s.type || null,
              notes: s.notes?.trim() || null,
              created_by: uid(),
            });
            // Added at the account desk for someone else: the place (and its card) becomes theirs.
            const owner = forUser && forUser !== uid() ? forUser : uid();
            if (owner !== uid()) await b.update("locations", loc.id, { created_by: owner });
            const before = data.stops.filter((x) => x.route_id === routeId).sort((x, y) => x.position - y.position);
            const last = Math.max(-1, ...before.map((x) => x.position));
            // Still in distance order (nobody moved a stop)? Then the new stop takes its place in it;
            // otherwise it goes at the end, keeping the order the person chose.
            const sorted = await inDistanceOrder(before);
            const added = await b.insert("route_locations", { route_id: routeId, location_id: loc.id, position: last + 1, completed: false });
            await saveCardFor(loc.id, owner, s);
            if (sorted) await saveOrder(await orderByDistance([...before.map(withAddress), { ...added, address: loc.address }]));
          }),
        sortStops: (routeId) =>
          run(async () => {
            const list = data.stops.filter((x) => x.route_id === routeId).sort((x, y) => x.position - y.position);
            await saveOrder(await orderByDistance(list.map(withAddress)));
          }),
        removeStop: async (stopId) => {
          setData((d) => ({ ...d, stops: d.stops.filter((x) => x.id !== stopId) }));
          saveLater(() => b.remove("route_locations", stopId));
        },
        toggleStop: async (stop) => {
          const completed = !stop.completed;
          setData((d) => ({ ...d, stops: d.stops.map((x) => (x.id === stop.id ? { ...x, completed } : x)) }));
          saveLater(() => b.update("route_locations", stop.id, { completed }));
        },
        updateRoute: (routeId, patch) =>
          run(async () => {
            if (!patch.name.trim()) throw new Error(t("Give the route a name."));
            await b.update("routes", routeId, { name: patch.name.trim(), description: patch.description.trim() || null });
          }),
        updateStop: (locationId, s) =>
          run(async () => {
            if (!s.name.trim()) throw new Error(t("Give the stop a name first."));
            await b.update("locations", locationId, { name: s.name.trim(), address: s.address?.trim() || null, type: s.type || null, notes: s.notes?.trim() || null });
            await saveCardFor(locationId, data.locations.find((l) => l.id === locationId)?.created_by ?? uid(), s);
          }),
        moveStop: (stopId, by) =>
          run(async () => {
            const stop = data.stops.find((x) => x.id === stopId);
            if (!stop) return;
            const list = data.stops.filter((x) => x.route_id === stop.route_id).sort((x, y) => x.position - y.position);
            const i = list.findIndex((x) => x.id === stopId);
            const other = list[i + by];
            if (!other) return;
            // Number them 0, 1, 2… with the two swapped, so equal or missing positions can't get stuck.
            const order = list.map((x) => x.id);
            [order[i], order[i + by]] = [order[i + by], order[i]];
            for (const [position, id] of order.entries()) {
              if (list.find((x) => x.id === id)!.position !== position) await b.update("route_locations", id, { position });
            }
          }),
        resetRoute: (routeId) =>
          run(async () => {
            for (const s of data.stops.filter((x) => x.route_id === routeId && x.completed)) {
              await b.update("route_locations", s.id, { completed: false });
            }
          }),
        addCategory: (name, description, shared, icon) =>
          run(async () => {
            await b.insert("personal_categories", {
              user_id: uid(),
              name: name.trim(),
              description: description?.trim() || null,
              icon: icon || "auto",
              status: "active",
              ...(shared ? { shared: true } : {}),
            });
          }),
        saveSettings: (next) => run(() => b.saveSettings(next)),
        setRole: (userId, role) => run(() => b.setRole(userId, role)),
        adminSetPassword: (userId, password) => b.adminSetPassword(userId, password),
        adminUpdatePerson: (userId, patch) => run(() => b.adminUpdatePerson(userId, patch)),
        adminDeletePerson: (userId) => run(() => b.adminDeletePerson(userId)),
        ownerCreateAccount: (input) => run(() => b.ownerCreateAccount(input)),
        uploadPhotos: async (list, onProgress) => {
          if (!b.uploadPhoto) throw new Error(t("Photos aren't available here."));
          uid();
          let done = 0;
          const added: Photo[] = [];
          // Print copies also go to the Owner's Google Drive, when that's set up. The website's photo
          // comes first; a print copy that doesn't make it never stops the photo from being shared.
          const drive = await b.photoDriveUrl?.().catch(() => null);
          const week = weekOf(new Date());
          const folder = `${week} ${parshaOfWeek(week).english}`;
          const who = (me?.name || me?.username || "Photo").replace(/[\\/:*?"<>|]/g, "").trim();
          let n = 0;
          const toDrive = async (source?: Blob) => {
            if (!drive || !source) return;
            const name = `${who} ${today()} ${String(++n).padStart(2, "0")}-${Math.random().toString(36).slice(2, 6)}.jpg`;
            try {
              await sendToDrive(drive, { week: folder, name, photo: await printCopy(source) });
            } catch (e) {
              console.warn("Print copy not saved to Drive", e);
            }
          };
          try {
            // Two at a time: quicker than one by one, gentle on slow phone connections.
            const queue = [...list];
            const worker = async () => {
              for (let next = queue.shift(); next; next = queue.shift()) {
                const [photo] = await Promise.all([b.uploadPhoto!(next.full, next.thumb, { width: next.width, height: next.height, color: next.color }), toDrive(next.source)]);
                added.push(photo);
                onProgress?.(++done);
              }
            };
            await Promise.all([worker(), worker()]);
          } finally {
            if (added.length) setPhotos((p) => [...added, ...p]);
          }
        },
        setReportViewer: async (userId, allowed) => {
          const row = viewerRows.find((v) => v.user_id === userId);
          if (allowed && !row) {
            const saved = await b.insert("report_viewers", { user_id: userId }).catch((e: Error) => {
              throw new Error(/report_viewers|relation|schema cache/.test(e.message) ? t("Run database update 016 in Supabase first.") : e.message);
            });
            setViewerRows((v) => [...v, saved]);
          } else if (!allowed && row) {
            await b.remove("report_viewers", row.id);
            setViewerRows((v) => v.filter((x) => x.id !== row.id));
          }
        },
        addPoster: async (picture, times, starts, ends) => {
          if (starts && ends && ends < starts) throw new Error(t("The end date is before the start date."));
          if (picture && !b.uploadPosterImage) throw new Error(t("Posters aren't available here."));
          const image_url = picture ? await b.uploadPosterImage!(await posterImage(picture)) : "builtin:photos-promo";
          // The start date is only sent when there is one, so posters still work before update 018.
          const saved = await b.insert("posters", { image_url, times, ends, active: true, ...(starts ? { starts } : {}) }).catch((e: Error) => {
            if (/starts/.test(e.message)) throw new Error(t("To use a start date, run database update 018 in Supabase first."));
            throw new Error(/posters|relation|schema cache/.test(e.message) ? t("Run database update 017 in Supabase first.") : e.message);
          });
          setPosters((list) => [...list, saved]);
        },
        updatePoster: async (id, patch) => {
          setPosters((list) => list.map((x) => (x.id === id ? { ...x, ...patch } : x)));
          saveLater(() => b.update("posters", id, patch));
        },
        deletePoster: async (id) => {
          setPosters((list) => list.filter((x) => x.id !== id));
          saveLater(() => b.remove("posters", id));
        },
        saveChanukah: async (entry, id) => {
          const me_ = uid();
          if (!entry.people.length) throw new Error(t("Add who went."));
          if (!entry.place.trim()) throw new Error(t("Write where you were."));
          if (!entry.menorahs.length && !entry.given_out) throw new Error(t("Add a menorah you lit or how many you gave out."));
          const clean: ChanukahInput = { ...entry, place: entry.place.trim(), notes: entry.notes?.trim() || null, menorahs: entry.menorahs.map((n) => Math.max(0, Math.round(n) || 0)) };
          const missing = (e: Error) => new Error(/chanukah|relation|schema cache/.test(e.message) ? t("Run database update 019 in Supabase first.") : e.message);
          let next: ChanukahEntry[];
          if (id) {
            next = (chanukah ?? []).map((x) => (x.id === id ? { ...x, ...clean } : x));
            await b.update("chanukah_entries", id, clean).catch((e: Error) => {
              throw missing(e);
            });
          } else {
            const saved = await b.insert("chanukah_entries", { ...clean, user_id: me_ }).catch((e: Error) => {
              throw missing(e);
            });
            next = [...(chanukah ?? []), { ...saved, people: clean.people, menorahs: clean.menorahs }];
          }
          setChanukah(next);
          refreshChanukahTotals(next);
        },
        deleteChanukah: async (id) => {
          const next = (chanukah ?? []).filter((x) => x.id !== id);
          setChanukah(next);
          await b.remove("chanukah_entries", id);
          refreshChanukahTotals(next);
        },
        deleteChanukahTests: async () => {
          const tests = (chanukah ?? []).filter((x) => x.is_test && x.user_id === me?.id);
          if (!tests.length) return;
          setChanukah((chanukah ?? []).filter((x) => !tests.includes(x)));
          for (const x of tests) await b.remove("chanukah_entries", x.id).catch(() => {});
        },
        setChanukahTester: async (userId, allowed) => {
          const row = testerRows.find((v) => v.user_id === userId);
          if (allowed && !row) {
            const saved = await b.insert("chanukah_testers", { user_id: userId }).catch((e: Error) => {
              throw new Error(/chanukah|relation|schema cache/.test(e.message) ? t("Run database update 019 in Supabase first.") : e.message);
            });
            setTesterRows((v) => [...v, saved]);
          } else if (!allowed && row) {
            await b.remove("chanukah_testers", row.id);
            setTesterRows((v) => v.filter((x) => x.id !== row.id));
          }
        },
        addRosterName: async (yeshiva, last, first) => {
          const row = { yeshiva: yeshiva.trim(), last_name: last.trim(), first_name: first.trim() };
          if (!row.yeshiva || !row.last_name || !row.first_name) throw new Error(t("Fill in the yeshiva, the last name and the first name."));
          if (roster.some((r) => r.yeshiva === row.yeshiva && r.last_name.toLowerCase() === row.last_name.toLowerCase() && r.first_name.toLowerCase() === row.first_name.toLowerCase()))
            throw new Error(t("That name is already on this yeshiva's list."));
          const saved = await b.insert("roster", row).catch((e: Error) => {
            throw new Error(/roster|relation|schema cache/.test(e.message) ? t("Run database update 023 in Supabase first.") : e.message);
          });
          setRoster((r) => [...r, saved]);
        },
        updateRosterName: async (id, patch) => {
          const clean = { yeshiva: patch.yeshiva.trim(), last_name: patch.last_name.trim(), first_name: patch.first_name.trim() };
          if (!clean.yeshiva || !clean.last_name || !clean.first_name) throw new Error(t("Fill in the yeshiva, the last name and the first name."));
          await b.update("roster", id, clean);
          setRoster((r) => r.map((x) => (x.id === id ? { ...x, ...clean } : x)));
        },
        removeRosterName: async (id) => {
          await b.remove("roster", id);
          setRoster((r) => r.filter((x) => x.id !== id));
        },
        setReportAccess: async (userId, access) => {
          const row = viewerRows.find((v) => v.user_id === userId);
          if (!row) return;
          await b.update("report_viewers", row.id, { access }).catch((e: Error) => {
            throw new Error(/access|column|schema cache|not allowed|permission/i.test(e.message) ? t("Run database update 022 in Supabase first.") : e.message);
          });
          setViewerRows((v) => v.map((x) => (x.id === row.id ? { ...x, access } : x)));
        },
        addReportItem: async (name) => {
          if (!name.trim()) throw new Error(t("Give it a name."));
          const saved = await b.insert("report_items", { name: name.trim(), position: report?.items.length ?? 0 }).catch((e: Error) => {
            // Before update 022 only the Owner may change the items.
            throw new Error(/row-level security|not allowed|permission/i.test(e.message) ? t("Run database update 022 in Supabase first.") : e.message);
          });
          setReport((r) => (r ? { ...r, items: [...r.items, saved] } : r));
        },
        renameReportItem: async (id, name) => {
          if (!name.trim()) throw new Error(t("Give it a name."));
          setReport((r) => (r ? { ...r, items: r.items.map((x) => (x.id === id ? { ...x, name: name.trim() } : x)) } : r));
          saveLater(() => b.update("report_items", id, { name: name.trim() }));
        },
        moveReportItem: async (id, by) => {
          if (!report) return;
          const list = [...report.items].sort((x, y) => (x.position ?? 0) - (y.position ?? 0) || x.created_at.localeCompare(y.created_at));
          const i = list.findIndex((x) => x.id === id);
          if (!list[i + by]) return;
          [list[i], list[i + by]] = [list[i + by], list[i]];
          const items = list.map((x, position) => ({ ...x, position }));
          setReport({ ...report, items });
          for (const x of items) if (report.items.find((y) => y.id === x.id)?.position !== x.position) saveLater(() => b.update("report_items", x.id, { position: x.position }));
        },
        removeReportItem: async (id) => {
          setReport((r) => (r ? { items: r.items.filter((x) => x.id !== id), counts: r.counts.filter((c) => c.item_id !== id) } : r));
          saveLater(() => b.remove("report_items", id));
        },
        setReportCount: async (itemId, week, patch) => {
          const existing = report?.counts.find((c) => c.item_id === itemId && c.week === week);
          if (existing) {
            setReport((r) => (r ? { ...r, counts: r.counts.map((c) => (c.id === existing.id ? { ...c, ...patch } : c)) } : r));
            saveLater(() => b.update("report_counts", realId(existing.id), patch));
            return;
          }
          const tempId = `new-${newId()}`;
          const row = { item_id: itemId, week, sold: patch.sold ?? null, needed: patch.needed ?? null };
          setReport((r) => (r ? { ...r, counts: [...r.counts, { ...row, id: tempId, created_at: new Date().toISOString() }] } : r));
          saveLater(async () => {
            const saved = await b.insert("report_counts", row);
            savedIds.current.set(tempId, saved.id);
            setReport((r) => (r ? { ...r, counts: r.counts.map((c) => (c.id === tempId ? { ...c, id: saved.id } : c)) } : r));
          });
        },
        deletePhoto: async (id) => {
          const photo = photos.find((x) => x.id === id);
          if (!photo || !b.deletePhoto) return;
          await b.deletePhoto(photo);
          setPhotos((p) => p.filter((x) => x.id !== id));
        },
        archiveCategory: (id, archived) => run(() => b.update("personal_categories", id, { status: archived ? "archived" : "active" })),
        setHiddenWeeks: (key, ranges) =>
          run(async () => {
            const bi = builtins(data.categories).find((x) => x.type === key);
            if (!bi) return b.update("personal_categories", key, hideFields(data.categories.find((c) => c.id === key), ranges));
            const fields = { ...hideFields(bi.row, ranges), name: bi.name, description: builtinDescription(bi.removed) };
            if (bi.row) await b.update("personal_categories", bi.row.id, fields);
            else await b.insert("personal_categories", { user_id: uid(), icon: builtinIcon(bi.type), shared: true, ...fields } as Parameters<typeof b.insert<"personal_categories">>[1]);
          }).catch(needs009),
        deleteCategory: (id) => run(() => b.remove("personal_categories", id)),
        deleteMivtzaEverywhere: (key) =>
          run(async () => {
            // Every entry of this mivtza, from everyone's history, then the mivtza itself.
            const isBuiltin = key === "tefillin" || key === "shabbos_candles";
            const entries = data.activity.filter((a) => (isBuiltin ? a.category_type === key : a.personal_category_id === key));
            for (const a of entries) await b.remove("mivtzoim_activity", a.id);
            if (isBuiltin) {
              const current = builtins(data.categories).find((x) => x.type === key)!;
              const status = current.hidden ? "archived" : "active";
              if (current.row) await b.update("personal_categories", current.row.id, { description: builtinDescription(true), status });
              else await b.insert("personal_categories", { user_id: uid(), name: current.name, description: builtinDescription(true), icon: builtinIcon(current.type), status, shared: true });
            } else {
              await b.remove("personal_categories", key);
            }
          }),
        updateBuiltin: (type, patch) =>
          run(async () => {
            const current = builtins(data.categories).find((x) => x.type === type)!;
            if (patch.name !== undefined && !patch.name.trim()) throw new Error(t("Give it a name."));
            const name = patch.name?.trim() ?? current.name;
            // Renaming or removing keeps the weeks it's hidden in; `hidden` sets every week or none.
            const ranges = patch.hidden === undefined ? current.ranges : patch.hidden ? [{ from: null, to: null }] : [];
            const fields = { ...hideFields(current.row, ranges), name, description: builtinDescription(patch.removed ?? current.removed) };
            if (current.row) await b.update("personal_categories", current.row.id, fields);
            else await b.insert("personal_categories", { user_id: uid(), icon: builtinIcon(type), shared: true, ...fields } as Parameters<typeof b.insert<"personal_categories">>[1]);
          }).catch(needs009),
        reorderMivtzoim: async (keys) => {
          const list = builtins(data.categories);
          const rowId = (key: string) => list.find((x) => x.type === key)?.row?.id ?? key;
          // Once Tefillin and Candles have their settings rows, moves show instantly and save in the background.
          if (list.every((x) => x.row)) {
            const changed = keys.map((key, position) => ({ id: rowId(key), position })).filter(({ id, position }) => data.categories.find((c) => c.id === id)?.position !== position);
            setData((d) => ({ ...d, categories: d.categories.map((c) => ({ ...c, position: changed.find((x) => x.id === c.id)?.position ?? c.position })) }));
            for (const { id, position } of changed) saveLater(() => b.update("personal_categories", id, { position }));
            return;
          }
          return run(async () => {
            const list = builtins(data.categories);
            for (const [position, key] of keys.entries()) {
              const bi = list.find((x) => x.type === key);
              if (bi) {
                if (bi.row) {
                  if (bi.row.position !== position) await b.update("personal_categories", bi.row.id, { position });
                } else {
                  await b.insert("personal_categories", { user_id: uid(), name: bi.name, description: null, icon: builtinIcon(bi.type), status: "active", shared: true, position });
                }
              } else if (data.categories.find((c) => c.id === key)?.position !== position) {
                await b.update("personal_categories", key, { position });
              }
            }
          }).catch((e: Error) => {
            throw new Error(e.message.includes("position") ? t("Run the latest database update (007) in Supabase first.") : e.message);
          });
        },
        updateCategory: (id, name, description, icon) =>
          run(async () => {
            if (!name.trim()) throw new Error(t("Give it a name."));
            await b.update("personal_categories", id, { name: name.trim(), description: description.trim() || null, ...(icon ? { icon } : {}) });
          }),
      },
    };
    if (!guest) return value;
    // Signing in, creating an account and resetting a password still work; nothing else saves.
    const { signIn, signUp, requestPasswordReset, updatePassword, finishRecovery } = value.auth;
    return {
      ...value,
      actions: sampleOnly(value.actions, askSignIn),
      auth: { ...sampleOnly(value.auth, askSignIn), signIn, signUp, requestPasswordReset, updatePassword, finishRecovery, recovering },
    };
  }, [backend, status, error, me, data, mine, settings, people, photos, cards, viewerRows, roster, report, posters, chanukah, chanukahTotals, testerRows, recovering, toast, notify, refresh, load, signInAsked, askSignIn, closeSignIn]);

  return <DataContext.Provider value={value}>{children}</DataContext.Provider>;
}
