"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useOptimistic, useRef, useState, useSyncExternalStore, useTransition } from "react";
import { CATEGORY_LABELS } from "@/lib/categories";
import { CURRENCY } from "@/lib/currency";
import { formatMoney } from "@/lib/money";
import { readOverlay, readSnapshot, subscribe, tagTotals, withQueued, type Overlaid } from "@/lib/offline";
import { monthLabel, monthOf, shiftMonth } from "@/lib/month";
import { liveUrl } from "@/lib/opening";
import { todayLocal, withPlaceholder } from "@/lib/present";
import { byCategory, dayLabel, groupByDay, rangeText, shareText, sumCents } from "@/lib/summary";
import { sameTag } from "@/lib/tags";
import type { ExpenseItem, TagTotal } from "@/server/queries";
import { Avatar } from "./Avatar";
import { CategoryIcon } from "./CategoryIcon";
import { ExpenseSheet } from "./ExpenseSheet";
import { ExportSheet } from "./ExportExpenses";
import { HomeReminder } from "./HomeReminder";
import { AddIcon, BackIcon, ChevronIcon, InstallIcon, RefreshIcon, SettingsIcon, TagIcon } from "./Icons";
import { PullToRefresh } from "./PullToRefresh";
import { OfflineNote } from "./OfflineNote";
import { SegmentedControl } from "./SegmentedControl";
import { Bone, ListSkeleton, RefreshSkeleton, SkeletonRow } from "./Skeleton";
import { Toast, type ToastMsg } from "./Toast";
import { Tray } from "./Tray";
import { useSync } from "./useSync";

type Props = {
  /** The shown tag's expenses, or the shown month's; near a month's edge possibly the neighbouring month's too. */
  expenses: ExpenseItem[];
  /** Every tag in use, with all-time totals. */
  tags: TagTotal[];
  /** The month asked for in the address, or null for the current one. */
  month: string | null;
  /** Show this tag's expenses across all months instead of one month. */
  tag: string | null;
  image: string | null;
  serverToday: string;
  /**
   * The page the phone shows when it can't load the real one: `expenses` is everything on the phone
   * as of the last sync, and moving around stays on this page.
   */
  offlineCopy?: boolean;
};

type Tab = "expenses" | "categories" | "tags";
type Dated = { occurredOn: string; tag: string };
type Row = ExpenseItem | Overlaid;
type TrayState = { mode: "add" } | { mode: "edit"; id: string } | null;

const money = (cents: number) => formatMoney(cents, CURRENCY);

// "Today" is the device's date. It is re-read on every render (at least every 30s, see useSync).
const noSubscription = () => () => {};
const readToday = () => todayLocal();
const NOTHING: Overlaid[] = [];
const isQueued = (e: Row): e is Overlaid => "at" in e && !("sent" in e);

export function ExpensesView({ expenses, tags, month, tag, image, serverToday, offlineCopy = false }: Props) {
  const router = useRouter();
  const today = useSyncExternalStore(noSubscription, readToday, () => serverToday);
  const thisMonth = monthOf(today);
  const shown = month ?? thisMonth;
  /** Does an expense belong on this screen? */
  const fits = (e: Dated) => (tag ? sameTag(e.tag, tag) : monthOf(e.occurredOn) === shown);
  // Expenses logged on this phone show at once, on top of what the server knows.
  const overlay = useSyncExternalStore(subscribe, readOverlay, () => NOTHING);
  const waiting = overlay.filter((e) => isQueued(e) && !e.deleted).length;

  // The month's tab is kept while a tag is open, so going back returns to the list of tags.
  const [monthTab, setMonthTab] = useState<Tab>("expenses");
  const [tagTab, setTagTab] = useState<Tab>("expenses");
  const tab = tag ? tagTab : monthTab;
  const setTab = tag ? setTagTab : setMonthTab;
  const [tray, setTray] = useState<TrayState>(null);
  const trayOpen = useRef(false);
  trayOpen.current = !!tray;
  // Don't poll while a sheet is open; foreground/online refreshes still run.
  const { refresh, refreshing, pullRefresh, pulledRefreshing, offline, sendQueued, updateCopy } = useSync({ offlineCopy, sheetOpen: () => trayOpen.current });
  const [toast, setToast] = useState<ToastMsg>(null);
  const clearToast = useCallback(() => setToast(null), []);

  // Changing month or tag: the heading changes at once, the rest is a skeleton until the data lands.
  const [heading, setHeading] = useOptimistic({ month: shown, tag });
  const [turning, turn] = useTransition();
  const go = (url: string, how: "push" | "replace") => {
    // Next picks the change up from the address without asking the server.
    if (offlineCopy) window.history[how === "push" ? "pushState" : "replaceState"](null, "", url);
    // A real page load, which falls back to the offline copy.
    else if (offline) window.location.assign(liveUrl(url));
    else if (how === "push") router.push(url);
    else router.replace(url, { scroll: false });
  };
  const goTo = (m: string) =>
    turn(() => {
      setHeading({ month: m, tag: null });
      go(m === thisMonth ? "/" : `/?month=${m}`, "replace");
    });
  const openTag = (t: string) => {
    setTagTab("expenses");
    turn(() => {
      setHeading({ month: shown, tag: t });
      // The month stays in the address, for the way back. Pushed, so the phone's own back works too.
      go(`/?${new URLSearchParams({ ...(month && { month }), tag: t })}`, "push");
    });
  };
  const [exporting, setExporting] = useState(false);
  const loading = turning || pulledRefreshing;

  // A new expense: the sheet hides as soon as it's sent and a placeholder row stands in where it
  // will land, until it's in the list; then that row is tinted for a moment. A failed save shows
  // the sheet again (still mounted, so nothing typed is lost) with the error.
  const [savingOn, setSavingOn] = useState<(Dated & { id: string }) | null>(null); // the expense being saved
  const saving = savingOn !== null;
  const items = withQueued(expenses, overlay).filter((e) => fits(e) && e.id !== savingOn?.id);
  const total = sumCents(items);
  const copy = overlay.length ? readSnapshot() : null;
  const allTags = copy ? tagTotals(withQueued(copy.expenses, overlay)) : tags;
  const tagNames = allTags.map((t) => t.tag);

  const openItem = tray?.mode === "edit" ? items.find((e) => e.id === tray.id) : undefined;
  // The expense that's open here was deleted on another device: close it and say why.
  const missing = tray?.mode === "edit" && !openItem;
  useEffect(() => {
    if (!missing) return;
    setTray(null);
    setToast({ text: "This expense is no longer here", tone: "neutral" });
  }, [missing]);

  const [landed, setLanded] = useState<(Dated & { id: string }) | null>(null);
  const arrived = !!landed && items.some((e) => e.id === landed.id);
  const waitingOn = savingOn ?? (landed && !arrived ? landed : null);
  const placeholderOn = waitingOn && fits(waitingOn) ? waitingOn.occurredOn : null;
  const entries = withPlaceholder(items, placeholderOn);
  useEffect(() => {
    if (placeholderOn) scrollToView(document.querySelector(".new-item"));
  }, [placeholderOn]);
  useEffect(() => {
    if (!landed) return;
    if (arrived) scrollToView(document.getElementById(`item-${landed.id}`));
    // Clear the tint after it plays; give up on the placeholder if the expense never shows up.
    const t = setTimeout(() => setLanded(null), arrived ? 2000 : 8000);
    return () => clearTimeout(t);
  }, [landed, arrived]);

  // No other sheet while a hidden one is still saving.
  const openTray = (t: TrayState) => {
    if (!saving) setTray(t);
  };
  const openExpense = (e: Row) => {
    if (!offline || isQueued(e)) return openTray({ mode: "edit", id: e.id });
    setToast({ text: "Connect to the internet to edit this", tone: "negative" });
  };
  const startSaving = (expense: Dated & { id: string }) => {
    setTab("expenses");
    setSavingOn(expense);
  };
  const failed = () => {
    setSavingOn(null);
    // Once the sheet is back, bring its error into view.
    setTimeout(() => document.querySelector(".tray .help--error")?.scrollIntoView({ block: "nearest" }), 50);
  };
  const saved = ({ isNew, ...expense }: Dated & { id: string; isNew: boolean }) => {
    setTray(null);
    setSavingOn(null);
    if (!isNew) void updateCopy();
    const elsewhere = !fits(expense);
    if (isNew && !elsewhere) setLanded(expense);
    const unsent = readOverlay().some((e) => e.id === expense.id && isQueued(e));
    const text = unsent
      ? "Saved on this phone"
      : elsewhere && !tag
        ? `Saved to ${monthLabel(monthOf(expense.occurredOn))}`
        : isNew
          ? "Expense added"
          : "Changes saved";
    setToast({ text, tone: "neutral" });
  };
  const deleted = () => {
    setTray(null);
    void updateCopy();
    setToast({ text: "Expense deleted", tone: "neutral" });
  };

  return (
    <div className="shell shell--fab">
      <header className="topbar">
        <h1 className="topbar__title">Magkano</h1>
        <button type="button" className="action-btn" aria-label={refreshing ? "Refreshing" : "Refresh"} onClick={refresh} disabled={refreshing}>
          <span className={`refresh-icon ${refreshing ? "is-spinning" : ""}`}>
            <RefreshIcon />
          </span>
        </button>
        <Link href="/settings" className="action-btn" aria-label="Settings">
          <SettingsIcon />
        </Link>
        <Avatar key={String(offline)} image={offline ? null : image} />
      </header>

      <PullToRefresh onRefresh={pullRefresh} />

      <OfflineNote offline={offline} waiting={saving ? 0 : waiting} />

      <HomeReminder />

      <section className="card balance" aria-label={heading.tag ? "Tag total" : "Month total"}>
        {heading.tag ? (
          <div className="month-nav">
            <button type="button" className="action-btn" aria-label="Back to the month" onClick={() => goTo(shown)}>
              <BackIcon />
            </button>
            <h2 className="month-nav__label">{heading.tag}</h2>
            <span className="month-nav__spacer" />
          </div>
        ) : (
          <div className="month-nav">
            <button type="button" className="action-btn" aria-label="Previous month" onClick={() => goTo(shiftMonth(heading.month, -1))}>
              <BackIcon />
            </button>
            <h2 className="month-nav__label" aria-live="polite">
              {monthLabel(heading.month)}
            </h2>
            <button type="button" className="action-btn" aria-label="Next month" onClick={() => goTo(shiftMonth(heading.month, 1))} disabled={heading.month >= thisMonth}>
              <ChevronIcon />
            </button>
          </div>
        )}
        {loading ? (
          <TotalSkeleton />
        ) : (
          <div aria-live="polite">
            <p className="balance__amount">
              <span className="visually-hidden">Spent </span>
              {money(total)}
            </p>
            <p className="balance__label">
              {tag ? tagLine(items) : shown === thisMonth ? `${money(sumCents(items.filter((e) => e.occurredOn === today)))} today` : countText(items.length)}
            </p>
          </div>
        )}
        {heading.tag && (
          <button type="button" className="btn btn--secondary balance__export" disabled={loading || items.length === 0} onClick={() => setExporting(true)}>
            <InstallIcon />
            Export image
          </button>
        )}
      </section>

      <div style={{ marginTop: "var(--space-500)" }}>
        <SegmentedControl<Tab>
          name="tab"
          label="View"
          value={tab}
          onChange={setTab}
          options={[
            { value: "expenses", label: "Expenses" },
            { value: "categories", label: "Categories" },
            ...(heading.tag ? [] : [{ value: "tags" as const, label: "Tags" }]),
          ]}
        />
      </div>

      <div style={{ marginTop: "var(--space-500)" }}>
        {loading ? (
          <RefreshSkeleton>
            <ListSkeleton />
          </RefreshSkeleton>
        ) : tab === "tags" ? (
          <TagList tags={allTags} onOpen={openTag} />
        ) : entries.length === 0 ? (
          <div className="empty">
            <p className="empty__title">Nothing {tag ? "with this tag" : shown === thisMonth ? "logged this month" : `logged in ${monthLabel(shown)}`}</p>
            <p className="help">Tap the + button to add an expense.</p>
          </div>
        ) : tab === "expenses" ? (
          <section aria-label="Expenses">
            {groupByDay(entries).map(({ day, items: rows }) => {
              const real = rows.filter((r): r is Row => !("placeholder" in r));
              return (
                <div key={day} className="month">
                  <h3 className="month__label day-label">
                    {dayLabel(day, today)}
                    {real.length > 0 && <span className="day-label__total">{money(sumCents(real))}</span>}
                  </h3>
                  <ul className="card list">
                    {rows.map((item) =>
                      "placeholder" in item ? (
                        <NewItemPlaceholder key="new" />
                      ) : (
                        <li key={item.id} id={`item-${item.id}`} className={arrived && item.id === landed?.id ? "is-new" : undefined}>
                          <ExpenseRow item={item} showTag={!tag} onClick={() => openExpense(item)} />
                        </li>
                      ),
                    )}
                  </ul>
                </div>
              );
            })}
          </section>
        ) : (
          <section aria-label="Categories">
            <ul className="card list">
              {byCategory(items).map((c) => (
                <li key={c.category} className="static-row">
                  <span className="row__icon" aria-hidden>
                    <CategoryIcon id={c.category} />
                  </span>
                  <span className="row__main">
                    <span className="category-line">
                      <span className="row__title">{CATEGORY_LABELS[c.category]}</span>
                      <span className="row__amount">{money(c.cents)}</span>
                    </span>
                    <span className="share-bar" aria-hidden>
                      <span style={{ width: `${c.share * 100}%` }} />
                    </span>
                    <span className="category-line row__meta">
                      <span>{countText(c.count)}</span>
                      <span>{shareText(c.share)}</span>
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>

      <button type="button" className="btn btn--accent fab" aria-label="Add expense" onClick={() => openTray({ mode: "add" })}>
        <AddIcon />
      </button>

      <Tray open={!!tray && !missing && !saving} keepContent={saving} onClose={() => setTray(null)} title={tray?.mode === "edit" ? "Edit expense" : "Add expense"}>
        {tray?.mode === "add" && <ExpenseSheet key="add" tags={tagNames} initialTag={tag ?? undefined} onQueued={sendQueued} onSaved={saved} onDeleted={deleted} onSaving={startSaving} onFailed={failed} />}
        {openItem && <ExpenseSheet key={openItem.id} expense={openItem} tags={tagNames} onQueued={sendQueued} onSaved={saved} onDeleted={deleted} />}
      </Tray>

      {tag && (
        <ExportSheet
          open={exporting}
          tag={tag}
          onClose={() => setExporting(false)}
          onDone={(text) => {
            setExporting(false);
            setToast({ text, tone: "neutral" });
          }}
        />
      )}

      <Toast msg={toast} onDone={clearToast} />
    </div>
  );
}

const countText = (n: number) => `${n} ${n === 1 ? "expense" : "expenses"}`;

/** "5 expenses · Dec 20 – Dec 24, 2026" (newest first). */
const tagLine = (items: Row[]) =>
  items.length ? `${countText(items.length)} · ${rangeText(items.at(-1)!.occurredOn, items[0].occurredOn)}` : countText(0);

function TagList({ tags, onOpen }: { tags: TagTotal[]; onOpen: (tag: string) => void }) {
  if (tags.length === 0)
    return (
      <div className="empty">
        <p className="empty__title">No tags yet</p>
        <p className="help">Tag an expense, like “Siargao trip”, to see everything it cost here.</p>
      </div>
    );
  return (
    <section aria-label="Tags">
      <h3 className="month__label">All time</h3>
      <ul className="card list">
        {tags.map((t) => (
          <li key={t.tag}>
            <button type="button" className="row" onClick={() => onOpen(t.tag)}>
              <span className="row__icon" aria-hidden>
                <TagIcon />
              </span>
              <span className="row__main">
                <span className="row__title">
                  <span className="row__text">{t.tag}</span>
                </span>
                <span className="row__meta">{rangeText(t.first, t.last)}</span>
              </span>
              <span className="row__amount">{money(t.cents)}</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

function ExpenseRow({ item, showTag, onClick }: { item: Row; showTag: boolean; onClick: () => void }) {
  const label = CATEGORY_LABELS[item.category];
  const meta = [item.note && label, showTag && item.tag].filter(Boolean).join(" · ");
  return (
    <button type="button" className="row" onClick={onClick}>
      <span className="row__icon" aria-hidden>
        <CategoryIcon id={item.category} />
      </span>
      <span className="row__main">
        <span className="row__title">
          <span className="row__text">{item.note || label}</span>
        </span>
        {meta && <span className="row__meta">{meta}</span>}
        {isQueued(item) && (
          <span className={`row__meta row__sync${item.error ? " row__sync--error" : ""}`}>{item.error ? `Not synced: ${item.error}` : "Not synced yet"}</span>
        )}
      </span>
      <span className="row__amount">{money(item.amountCents)}</span>
    </button>
  );
}

/** Same height as the total and the line under it, so the card doesn't jump. */
function TotalSkeleton() {
  return (
    <div className="skeleton-stack" style={{ gap: "var(--space-100)" }} aria-hidden>
      <Bone w={190} h={48} />
      <Bone w={110} h={26} />
    </div>
  );
}

/**
 * Bring an element to the middle of the screen if any of it is hidden: under the top bar, or
 * near the bottom where the add button and toast sit. No animation with reduced motion.
 */
function scrollToView(el: Element | null) {
  if (!el) return;
  const r = el.getBoundingClientRect();
  const top = document.querySelector(".topbar")?.getBoundingClientRect().bottom ?? 0;
  if (r.top >= top && r.bottom <= window.innerHeight - 160) return;
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  el.scrollIntoView({ block: "center", behavior: reduce ? "auto" : "smooth" });
}

/** Stands in for a new expense while it saves. */
function NewItemPlaceholder() {
  return (
    <li className="new-item">
      <span className="visually-hidden" role="status">
        Saving…
      </span>
      <div aria-hidden>
        <SkeletonRow titleW="60%" />
      </div>
    </li>
  );
}
