import { createClient } from "@supabase/supabase-js";
import { displayName, type LocationCard, type PersonalCategory, type Photo, type Profile, type TableName, type Tables } from "../types";
import { t } from "../i18n";
import { NOT_ALLOWED, checkEmail, checkPassword, loginKey, normalizeUsername, type Backend, type CommunityRow, type EmailPerson } from "./index";

/** Where email links (confirmation, password reset) send people back to. */
function siteUrl() {
  return `${window.location.origin}${process.env.NEXT_PUBLIC_BASE_PATH || ""}/`;
}

function fail(error: { message: string } | null) {
  if (error) throw new Error(dropped(error.message) ? t("The connection dropped. Check your internet and try again.") : error.message);
}

/** The request never reached the database (no signal, a dropped connection): browsers word this differently. */
const dropped = (message: string) => /Load failed|Failed to fetch|NetworkError|network connection|timed out/i.test(message);

/** Runs a read again (after a short wait) when the connection dropped, up to three tries in all. */
async function again<T extends { error: { message: string } | null }>(ask: () => PromiseLike<T>): Promise<T> {
  let res = await ask();
  for (let i = 0; i < 2 && res.error && dropped(res.error.message); i++) {
    await new Promise((r) => setTimeout(r, 700 * (i + 1)));
    res = await ask();
  }
  return res;
}

/**
 * Other accounts kept signed in on this device, so someone (like the Owner) can switch between
 * them. Each keeps its sign-in tokens, the same kind Supabase already keeps for the account in use.
 */
const ACCOUNTS_KEY = "sdm-accounts";
type Kept = { id: string; name: string; username: string | null; access_token: string; refresh_token: string };
function readKept(): Kept[] {
  try {
    return JSON.parse(localStorage.getItem(ACCOUNTS_KEY) || "[]");
  } catch {
    return [];
  }
}
function writeKept(list: Kept[]) {
  try {
    localStorage.setItem(ACCOUNTS_KEY, JSON.stringify(list));
  } catch {
    // Not remembered on this device.
  }
}

/** The hosted website: Supabase auth and Postgres with row level security. */
export function createSupabaseBackend(url: string, key: string): Backend {
  // Implicit flow: email links (confirmation, password reset) work on any device,
  // not only in the browser that asked for them.
  const sb = createClient(url, key, {
    auth: { flowType: "implicit", persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
  });

  /** Keep the account in use (with its newest tokens) in the list of accounts on this device. */
  async function keepCurrent() {
    const { data } = await sb.auth.getSession();
    const s = data.session;
    if (!s) return;
    const { data: p } = await sb.from("profiles").select("name, username").eq("id", s.user.id).maybeSingle();
    const entry: Kept = { id: s.user.id, name: p?.name || p?.username || s.user.email || "Account", username: p?.username ?? null, access_token: s.access_token, refresh_token: s.refresh_token };
    writeKept([...readKept().filter((k) => k.id !== entry.id), entry]);
  }

  async function uid() {
    const { data } = await sb.auth.getUser();
    if (!data.user) throw new Error(t("Please sign in again."));
    return data.user.id;
  }

  return {
    kind: "supabase",
    get storageLabel() {
      return t("Saved to your account. Sign in on any device to see it.");
    },
    hasAuth: true,

    async signedIn() {
      const { data } = await sb.auth.getSession();
      return !!data.session;
    },
    async currentUser() {
      // The sign-in kept on this phone (refreshed when it's about to run out), rather than asking
      // the server again each time: one wait less when the site opens. The database still checks
      // every request on its own.
      const { data: s } = await sb.auth.getSession();
      const user = s.session?.user;
      if (!user) return null;
      const { data: p } = await again(() => sb.from("profiles").select("id, name, username, partners, role, avatar_url").eq("id", user.id).maybeSingle());
      const username = p?.username || user.user_metadata?.username || null;
      return {
        id: user.id,
        name: p?.name || username || "You",
        username,
        email: user.email ?? null,
        partners: p?.partners ?? [],
        role: p?.role === "admin" ? "admin" : "user",
        language: user.user_metadata?.language ?? null,
        avatar_url: p?.avatar_url ?? null,
      };
    },
    async signIn(rawUsername, password) {
      // People sign in with their username; look up the email it belongs to.
      const { data: email } = await sb.rpc("login_email", { p_username: loginKey(rawUsername) });
      if (!email) throw new Error(t("That username and password don't match."));
      const { error } = await sb.auth.signInWithPassword({ email, password });
      if (!error) return;
      if (error.message.includes("not confirmed")) throw new Error(t("Confirm your email first: open the link we sent you, then sign in. Don't see it? Check your Spam or Promotions folder."));
      throw new Error(error.message.includes("Invalid login") ? t("That username and password don't match.") : error.message);
    },
    async signUp({ name, partners, username: rawUsername, email: rawEmail, password, language }) {
      const username = normalizeUsername(rawUsername);
      const email = checkEmail(rawEmail);
      checkPassword(password);
      const { data: free } = await sb.rpc("username_available", { p_username: username });
      if (free === false) throw new Error(t("That username is taken. Try another."));
      const { data, error } = await sb.auth.signUp({
        email,
        password,
        options: { emailRedirectTo: siteUrl(), data: { name, username, partners, language: language || "en" } },
      });
      if (error) throw new Error(error.message.includes("already registered") ? t("That email already has an account.") : error.message);
      return { needsConfirmation: !data.session };
    },
    async signOut() {
      // Only this device. Supabase's default ("global") would sign the account out on every phone and computer.
      const { data } = await sb.auth.getSession();
      if (data.session) writeKept(readKept().filter((k) => k.id !== data.session!.user.id));
      await sb.auth.signOut({ scope: "local" });
    },
    async savedAccounts() {
      await keepCurrent();
      return readKept().map(({ id, name, username }) => ({ id, name, username }));
    },
    async addAccount(rawUsername, password) {
      await keepCurrent();
      const { data: before } = await sb.auth.getSession();
      try {
        await this.signIn(rawUsername, password);
      } catch (e) {
        // Wrong password: stay in the account that was open.
        if (before.session) await sb.auth.setSession({ access_token: before.session.access_token, refresh_token: before.session.refresh_token });
        throw e;
      }
      await keepCurrent();
    },
    async switchAccount(userId) {
      await keepCurrent();
      const target = readKept().find((k) => k.id === userId);
      if (!target) throw new Error(t("Please sign in to that account again."));
      const { error } = await sb.auth.setSession({ access_token: target.access_token, refresh_token: target.refresh_token });
      if (error) {
        writeKept(readKept().filter((k) => k.id !== userId));
        throw new Error(t("That account was signed out. Add it again with its username and password."));
      }
      await keepCurrent();
    },
    async forgetAccount(userId) {
      writeKept(readKept().filter((k) => k.id !== userId));
    },
    async setLanguage(language) {
      // Kept with the account's sign-in details, so it follows the person to any phone.
      const { error } = await sb.auth.updateUser({ data: { language } });
      fail(error);
    },
    async updateProfile({ name, partners }) {
      const { error } = await sb.from("profiles").update({ name, partners }).eq("id", await uid());
      fail(error);
    },
    async requestPasswordReset(rawEmail) {
      const { error } = await sb.auth.resetPasswordForEmail(checkEmail(rawEmail), { redirectTo: siteUrl() });
      fail(error);
    },
    async updatePassword(password) {
      checkPassword(password);
      const { error } = await sb.auth.updateUser({ password });
      fail(error);
    },
    async verifyPassword(password) {
      const { data } = await sb.auth.getUser();
      if (!data.user?.email) throw new Error(t("Please sign in again."));
      const { error } = await sb.auth.signInWithPassword({ email: data.user.email, password });
      if (error) throw new Error(t("Your current password isn't right."));
    },
    async changeUsername(raw) {
      const username = normalizeUsername(raw);
      const id = await uid();
      const { data: mine } = await sb.from("profiles").select("username").eq("id", id).maybeSingle();
      if (mine?.username?.toLowerCase() === username) return;
      const { data: free } = await sb.rpc("username_available", { p_username: username });
      if (free === false) throw new Error(t("That username is taken. Try another."));
      const { error } = await sb.from("profiles").update({ username }).eq("id", id);
      if (error?.message.includes("duplicate")) throw new Error(t("That username is taken. Try another."));
      fail(error);
    },
    async changeEmail(raw) {
      const email = checkEmail(raw);
      const { data, error } = await sb.auth.updateUser({ email }, { emailRedirectTo: siteUrl() });
      if (error) throw new Error(error.message.includes("already") ? t("That email already has an account.") : error.message);
      return { needsConfirmation: data.user?.email?.toLowerCase() !== email };
    },
    onPasswordRecovery(cb) {
      sb.auth.onAuthStateChange((event) => {
        if (event === "PASSWORD_RECOVERY") cb();
      });
    },

    async list(table) {
      // The database hands back at most 1,000 rows at a time. Admins can see everyone's entries,
      // which is well past that, so ask page by page until a short page says it's the last.
      const PAGE = 1000;
      // A weak phone signal can drop one request: ask again a couple of times before giving up.
      const page = async (n: number) => {
        const { data, error } = await again(() => sb.from(table).select("*").order("id").range(n * PAGE, n * PAGE + PAGE - 1));
        fail(error);
        return (data ?? []) as Tables[typeof table][];
      };
      const rows = await page(0);
      // More than one page: ask for the next few at the same time instead of one after another.
      for (let next = 1; rows.length === next * PAGE; next += 4) {
        const more = await Promise.all([0, 1, 2, 3].map((i) => page(next + i)));
        for (const m of more) rows.push(...m);
        if (more.some((m) => m.length < PAGE)) break;
      }
      return rows;
    },
    async insert(table, row) {
      const { data, error } = await sb.from(table).insert(row as never).select().single();
      fail(error);
      return data as Tables[typeof table];
    },
    async update(table, id, patch) {
      const { data, error } = await sb.from(table).update(patch as never).eq("id", id).select("id");
      fail(error);
      // The database skips rows this account may not change, without an error: say so.
      if (Array.isArray(data) && data.length === 0) throw new Error(NOT_ALLOWED);
    },
    async remove(table: TableName, id) {
      const { data, error } = await sb.from(table).delete().eq("id", id).select("id");
      fail(error);
      if (Array.isArray(data) && data.length === 0) throw new Error(NOT_ALLOWED);
    },

    async joinGroup(code) {
      const { data, error } = await sb.rpc("join_group", { code });
      fail(error);
      return data as string;
    },
    async names(ids) {
      // In batches: hundreds of ids in one request make an address too long to send.
      const batches: string[][] = [];
      for (let i = 0; i < ids.length; i += 100) batches.push(ids.slice(i, i + 100));
      // All the batches at the same time.
      const answers = await Promise.all(batches.map((batch) => again(() => sb.from("profiles").select("id, name, partners").in("id", batch))));
      const data = answers.flatMap((res) => (res.data ?? []) as { id: string; name: string; partners: string[] | null }[]);
      const out: Record<string, string> = {};
      for (const id of ids) {
        const p = data.find((x) => x.id === id);
        out[id] = p ? displayName(p) : "Someone";
      }
      return out;
    },

    async getSettings() {
      const { data } = await sb.from("site_settings").select("*").eq("id", 1).maybeSingle();
      return data ?? {};
    },
    async saveSettings(settings) {
      const row = { ...settings, updated_at: new Date().toISOString(), updated_by: await uid() };
      const { error } = await sb.from("site_settings").update(row).eq("id", 1);
      fail(error);
    },
    async setRole(userId, role) {
      const { error } = await sb.from("profiles").update({ role }).eq("id", userId);
      fail(error);
    },
    async adminSetPassword(userId, password) {
      checkPassword(password);
      const { error } = await sb.rpc("admin_set_password", { p_user: userId, p_password: password });
      fail(error);
    },
    async adminUpdatePerson(userId, { name, username, email, partners }) {
      const { error } = await sb.rpc("admin_update_person", {
        p_user: userId,
        p_name: name.trim(),
        p_username: normalizeUsername(username),
        p_email: checkEmail(email),
        p_partners: partners,
      });
      if (error?.message.includes("admin_update_person")) throw new Error(t("Run the latest setup file in Supabase first."));
      fail(error);
    },
    async ownerCreateAccount({ name, partners, username: rawUsername, email: rawEmail, password, language }) {
      const username = normalizeUsername(rawUsername);
      const email = checkEmail(rawEmail);
      checkPassword(password);
      const { error } = await sb.rpc("owner_create_account", {
        p_name: name.trim(),
        p_username: username,
        p_email: email,
        p_password: password,
        p_partners: partners,
        p_language: language || "en",
      });
      if (!error) return;
      if (error.message.includes("owner_create_account")) throw new Error(t("Run the latest database update (013) in Supabase first."));
      if (error.message.includes("username is taken")) throw new Error(t("That username is taken. Try another."));
      if (error.message.includes("already has an account")) throw new Error(t("That email already has an account."));
      throw new Error(error.message);
    },
    async photoDriveUrl() {
      const { data, error } = await sb.from("photo_drive").select("url").eq("id", 1).maybeSingle();
      if (error) return null;
      return (data?.url as string | null) || null;
    },
    async setPhotoDriveUrl(url) {
      const { error } = await sb.from("photo_drive").upsert({ id: 1, url: url?.trim() || null, updated_at: new Date().toISOString() });
      if (error?.message.includes("photo_drive")) throw new Error(t("Run the latest database update (015) in Supabase first."));
      fail(error);
    },
    async emailList() {
      const { data, error } = await sb.rpc("email_list");
      if (error) throw new Error(/email_list|schema cache|does not exist/.test(error.message) ? "Run database update 021 in Supabase first." : error.message);
      return (data ?? []) as EmailPerson[];
    },
    async emailSenderUrl() {
      const { data, error } = await sb.from("email_sender").select("url").eq("id", 1).maybeSingle();
      if (error) return null;
      return (data?.url as string | null) || null;
    },
    async setEmailSenderUrl(url) {
      const { error } = await sb.from("email_sender").upsert({ id: 1, url: url?.trim() || null, updated_at: new Date().toISOString() });
      if (error?.message.includes("email_sender")) throw new Error("Run database update 021 in Supabase first.");
      fail(error);
    },
    async emailUnsubscribe(token, off) {
      const { data, error } = await sb.rpc("email_unsubscribe", { p_token: token, p_off: off });
      if (error) throw new Error(t("Something went wrong. Please try again."));
      return !!data;
    },
    async accessToken() {
      const { data } = await sb.auth.getSession();
      return data.session?.access_token ?? null;
    },
    async adminDeletePerson(userId) {
      const { error } = await sb.rpc("admin_delete_person", { p_user: userId });
      if (error?.message.includes("admin_delete_person")) throw new Error(t("Run the latest setup file in Supabase first."));
      fail(error);
    },
    async listPhotos() {
      const { data, error } = await sb.from("photos").select("*").order("created_at", { ascending: false }).limit(2000);
      if (error) return [];
      const url = (path: string) => sb.storage.from("photos").getPublicUrl(path).data.publicUrl;
      return (data as Photo[]).map((p) => ({ ...p, url: url(p.path), thumbUrl: url(p.thumb_path) }));
    },
    async uploadPhoto(full, thumb, info) {
      const me = await uid();
      const id = crypto.randomUUID();
      const ext = (b: Blob) => (b.type === "image/webp" ? "webp" : "jpg");
      // Each person's photos go in their own folder; the database only lets them write there.
      const path = `${me}/${id}.${ext(full)}`;
      const thumbPath = `${me}/${id}-thumb.${ext(thumb)}`;
      const store = sb.storage.from("photos");
      const put = (p: string, b: Blob) => store.upload(p, b, { contentType: b.type, cacheControl: "31536000", upsert: false });
      const [a, b] = await Promise.all([put(path, full), put(thumbPath, thumb)]);
      if (a.error || b.error) {
        await store.remove([path, thumbPath]).catch(() => {});
        const msg = (a.error ?? b.error)!.message;
        throw new Error(/bucket not found/i.test(msg) ? t("Photos aren't set up yet: run database update 011 in Supabase first.") : t("The photo didn't upload: {reason}", { reason: msg }));
      }
      const row = { id, user_id: me, path, thumb_path: thumbPath, width: info.width, height: info.height, color: info.color ?? null, bytes: full.size + thumb.size };
      const { data, error } = await sb.from("photos").insert(row).select().single();
      if (error) {
        await store.remove([path, thumbPath]).catch(() => {});
        throw new Error(error.message.includes("photos") ? t("Photos aren't set up yet: run database update 011 in Supabase first.") : error.message);
      }
      return { ...(data as Photo), url: store.getPublicUrl(path).data.publicUrl, thumbUrl: store.getPublicUrl(thumbPath).data.publicUrl };
    },
    async listCards() {
      const { data, error } = await sb.from("location_cards").select("*");
      if (error) return []; // not set up yet (database update 012)
      const cards = data as LocationCard[];
      const paths = cards.map((c) => c.image_path).filter((p): p is string => !!p);
      const links = new Map<string, string>();
      if (paths.length) {
        // The card pictures are private: links that work for a day, only for those allowed to see them.
        const { data: signed } = await sb.storage.from("cards").createSignedUrls(paths, 86400);
        for (const s of signed ?? []) if (s.path && s.signedUrl) links.set(s.path, s.signedUrl);
      }
      return cards.map((c) => ({ ...c, imageUrl: c.image_path ? links.get(c.image_path) ?? null : null }));
    },
    async saveCard(card, image) {
      const store = sb.storage.from("cards");
      const setup = t("Business cards aren't set up yet: run database update 012 in Supabase first.");
      let image_path: string | null | undefined;
      if (image) {
        image_path = `${card.user_id}/${card.location_id}.${image.type === "image/webp" ? "webp" : "jpg"}`;
        const { error } = await store.upload(image_path, image, { contentType: image.type, upsert: true, cacheControl: "3600" });
        if (error) throw new Error(/bucket not found/i.test(error.message) ? setup : t("The card picture didn't save: {reason}", { reason: error.message }));
      } else if (image === null) {
        const { data: old } = await sb.from("location_cards").select("image_path").eq("location_id", card.location_id).maybeSingle();
        if (old?.image_path) await store.remove([old.image_path]);
        image_path = null;
      }
      const row = { ...card, updated_at: new Date().toISOString(), ...(image_path !== undefined ? { image_path } : {}) };
      const { error } = await sb.from("location_cards").upsert(row, { onConflict: "location_id" });
      if (error) throw new Error(/location_cards/.test(error.message) ? setup : error.message);
    },
    async deletePhoto(photo) {
      const { data, error } = await sb.from("photos").delete().eq("id", photo.id).select("id");
      fail(error);
      if (Array.isArray(data) && data.length === 0) throw new Error(NOT_ALLOWED);
      await sb.storage.from("photos").remove([photo.path, photo.thumb_path]);
    },
    async sharedMivtzoim() {
      const { data, error } = await sb.rpc("shared_mivtzoim");
      if (error || !data) return [];
      return (data as Omit<PersonalCategory, "user_id" | "shared">[]).map((c) => ({ ...c, user_id: "", shared: true }));
    },
    async communityActivity(from, to) {
      const { data, error } = await sb.rpc("community_activity", { p_from: from, p_to: to });
      return error ? null : (data as CommunityRow[]);
    },
    async chanukahTotals(year) {
      const { data, error } = await sb.rpc("chanukah_totals", { p_year: year });
      if (error || !Array.isArray(data) || !data[0]) return null;
      const r = data[0] as { lit: number; people: number; given: number };
      return { lit: Number(r.lit) || 0, people: Number(r.people) || 0, given: Number(r.given) || 0 };
    },
    async listPeople() {
      const withEmail = await sb.rpc("admin_people");
      // Profile photos come from the profiles table itself (admins can read every row).
      const photos = await sb.from("profiles").select("id, avatar_url");
      const photoOf = new Map(((photos.data ?? []) as { id: string; avatar_url: string | null }[]).map((r) => [r.id, r.avatar_url]));
      const add = (list: Profile[]) => list.map((p) => ({ ...p, avatar_url: photoOf.get(p.id) ?? null }));
      if (!withEmail.error && withEmail.data) return add(withEmail.data as Profile[]);
      const { data, error } = await sb.from("profiles").select("id, name, username, partners, role");
      fail(error);
      return add((data ?? []) as Profile[]);
    },
    async uploadPosterImage(image) {
      const me = await uid();
      const store = sb.storage.from("photos");
      // In the Owner's own folder, the only place the database lets the Owner write.
      const path = `${me}/poster-${Date.now()}.${image.type === "image/webp" ? "webp" : "jpg"}`;
      const { error } = await store.upload(path, image, { contentType: image.type, cacheControl: "31536000", upsert: false });
      if (error) throw new Error(t("The picture didn't upload: {reason}", { reason: error.message }));
      return store.getPublicUrl(path).data.publicUrl;
    },
    async setAvatar(photo) {
      const me = await uid();
      const store = sb.storage.from("photos");
      const { data: old } = await sb.from("profiles").select("avatar_url").eq("id", me).maybeSingle();
      let url: string | null = null;
      if (photo) {
        // In the person's own photos folder, under a new name each time so phones don't show the old one.
        const path = `${me}/avatar-${Date.now()}.${photo.type === "image/webp" ? "webp" : "jpg"}`;
        const { error } = await store.upload(path, photo, { contentType: photo.type, cacheControl: "31536000", upsert: false });
        if (error) throw new Error(/bucket not found/i.test(error.message) ? t("Photos aren't set up yet: run database update 011 in Supabase first.") : t("The photo didn't upload: {reason}", { reason: error.message }));
        url = store.getPublicUrl(path).data.publicUrl;
      }
      const { error } = await sb.from("profiles").update({ avatar_url: url }).eq("id", me);
      fail(error);
      // Remove the old picture file, if it was one of ours.
      const oldPath = (old?.avatar_url as string | null)?.split("/photos/")[1];
      if (oldPath?.startsWith(`${me}/avatar-`)) await store.remove([oldPath]).catch(() => {});
      return url;
    },
  };
}
