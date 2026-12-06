"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import Link from "next/link";
import { formatMoney } from "@/lib/money";
import type { DiaryOverview } from "@/features/diary/api";

const startDateFormat = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });

function monthDetails(month: string) {
  const [year, number] = month.split("-").map(Number);
  return {
    year, number,
    length: new Date(Date.UTC(year, number, 0)).getUTCDate(),
    firstWeekday: (new Date(Date.UTC(year, number - 1, 1)).getUTCDay() + 6) % 7,
    label: new Intl.DateTimeFormat("en-IN", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(Date.UTC(year, number - 1, 1))),
  };
}

function dateKey(month: string, day: number) {
  return `${month}-${String(day).padStart(2, "0")}`;
}

function adjacentMonth(month: string, offset: number) {
  const [year, number] = month.split("-").map(Number);
  const date = new Date(Date.UTC(year, number - 1 + offset, 1));
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
}

export function MonthlyCollections({ overview }: { overview: DiaryOverview }) {
  const month = monthDetails(overview.month);
  const amounts = new Map(overview.monthlyCollections.map((day) => [day.date, day]));
  const defaultDate = overview.today.startsWith(`${overview.month}-`) ? overview.today : `${overview.month}-01`;
  const [selectedDate, setSelectedDate] = useState(defaultDate);
  const activeDate = selectedDate.startsWith(`${overview.month}-`) ? selectedDate : defaultDate;
  const maximum = Math.max(0, ...overview.monthlyCollections.map((day) => Number(day.amount) + Number(day.pendingAmount) + Number(day.reversedAmount)));

  return <section className="diary-insight-card diary-collection-card" aria-labelledby="collection-chart-title">
    <div className="diary-insight-card__head"><div><h2 id="collection-chart-title">{overview.month === overview.today.slice(0, 7) ? "This Month" : month.label}</h2><p>Cash by receipt date · current status</p></div></div>
    <dl className="diary-collection-totals">
      <div><dt><i className="diary-series-dot is-collected" />Collected</dt><dd>{formatMoney(overview.monthlyApprovedTotal)}</dd></div>
      <div><dt><i className="diary-series-dot is-pending" />Pending</dt><dd>{formatMoney(overview.monthlyPendingTotal)}</dd></div>
      <div><dt><i className="diary-series-dot is-reversed" />Reversed</dt><dd>{formatMoney(overview.monthlyReversedTotal)}</dd></div>
    </dl>
    <div className="diary-chart-scroll"><div className="diary-chart" style={{ gridTemplateColumns: `repeat(${month.length}, minmax(0, 1fr))` }} role="group" aria-label="Daily collected, pending, and reversed cash">
      {Array.from({ length: month.length }, (_, index) => {
        const day = index + 1;
        const date = dateKey(overview.month, day);
        const value = amounts.get(date);
        const collected = Number(value?.amount ?? 0);
        const pending = Number(value?.pendingAmount ?? 0);
        const reversed = Number(value?.reversedAmount ?? 0);
        const total = collected + pending + reversed;
        const height = maximum > 0 && total > 0 ? Math.max(5, total / maximum * 100) : 0;
        const label = `${date}: collected ${formatMoney(value?.amount ?? "0")}, pending ${formatMoney(value?.pendingAmount ?? "0")}, reversed ${formatMoney(value?.reversedAmount ?? "0")}`;
        return <button key={date} type="button" className={`diary-chart__day${date === activeDate ? " is-selected" : ""}${date === overview.today ? " is-today" : ""}`} onClick={() => setSelectedDate(date)} aria-label={label} title={label}>
          <span className="diary-chart__stack" style={{ height: `${height}%` }}>
            {collected > 0 && <span className="is-collected" style={{ flexGrow: collected }} />}
            {pending > 0 && <span className="is-pending" style={{ flexGrow: pending }} />}
            {reversed > 0 && <span className="is-reversed" style={{ flexGrow: reversed }} />}
          </span><span className="diary-chart__tick">{day === 1 || day % 7 === 0 || day === month.length ? day : ""}</span>
        </button>;
      })}
    </div></div>
  </section>;
}

export function MonthlyRecords({ overview }: { overview: DiaryOverview }) {
  const counts = overview.monthlyRecordCounts;
  const statuses = [
    { label: "Pending", value: counts.pending, tone: "is-pending" },
    { label: "Approved", value: counts.approved, tone: "is-collected" },
    { label: "Reversed", value: counts.reversed, tone: "is-reversed" },
    { label: "Rejected", value: counts.rejected, tone: "is-rejected" },
  ];

  return <section className="diary-insight-card diary-record-card" aria-labelledby="monthly-records-title">
    <div className="diary-insight-card__head"><div><h2 id="monthly-records-title">Records added</h2><p>{monthDetails(overview.month).label} activity</p></div></div>
    <div className="diary-record-card__new"><span><i className="diary-series-dot is-new" />New Dairy</span><strong>{counts.newDairies ?? "—"}</strong></div>
    <div className="diary-record-card__bar" role="img" aria-label={statuses.map(({ label, value }) => `${label}: ${value}`).join(", ")}>
      {statuses.map(({ label, value, tone }) => value > 0 && <span key={label} className={tone} style={{ flexGrow: value }} />)}
    </div>
    <dl className="diary-record-card__statuses">{statuses.map(({ label, value, tone }) => <div key={label}><dt><i className={`diary-series-dot ${tone}`} />{label}</dt><dd>{value}</dd></div>)}</dl>
    <p className="diary-record-card__note">New Dairy: first approved receipt this month. Statuses: entries created this month, shown as they stand now.</p>
  </section>;
}

export function InstallmentCalendar({ overview, loading, onMonthChange, onOpenHistory }: { overview: DiaryOverview; loading: boolean; onMonthChange: (month: string) => void; onOpenHistory: (customerId: string) => void }) {
  const month = monthDetails(overview.month);
  const dueDates = new Map(overview.dueDates.map((due) => [due.date, due.customers]));
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [hoveredDate, setHoveredDate] = useState<string | null>(null);
  const [popoverPosition, setPopoverPosition] = useState<{ left: number; top: number } | null>(null);
  const calendarRef = useRef<HTMLElement>(null);
  const dateButtons = useRef(new Map<string, HTMLButtonElement>());
  const popoverRef = useRef<HTMLDivElement>(null);
  const hoverCloseTimer = useRef<number | null>(null);
  const candidateDate = hoveredDate ?? selectedDate;
  const activeDate = candidateDate?.startsWith(`${overview.month}-`) ? candidateDate : null;
  const customers = activeDate ? dueDates.get(activeDate) ?? [] : [];

  useEffect(() => () => { if (hoverCloseTimer.current !== null) window.clearTimeout(hoverCloseTimer.current); }, []);
  useLayoutEffect(() => {
    if (!activeDate) return;
    const positionPopover = () => {
      const anchor = dateButtons.current.get(activeDate);
      const popover = popoverRef.current;
      const calendar = calendarRef.current;
      if (!anchor || !popover || !calendar) return;
      const date = anchor.getBoundingClientRect();
      const panel = popover.getBoundingClientRect();
      const margin = 12;
      const gap = 8;
      const rightSpace = window.innerWidth - date.right - margin - gap;
      const leftSpace = date.left - margin - gap;
      let left: number;
      let top: number;
      if (rightSpace >= panel.width) {
        left = date.right + gap;
        top = date.top;
      } else if (leftSpace >= panel.width) {
        left = date.left - panel.width - gap;
        top = date.top;
      } else {
        left = Math.min(Math.max(margin, date.left), window.innerWidth - panel.width - margin);
        top = window.innerHeight - date.bottom - margin >= panel.height ? date.bottom + gap : date.top - panel.height - gap;
      }
      top = Math.min(Math.max(margin, top), Math.max(margin, window.innerHeight - panel.height - margin));
      const calendarBounds = calendar.getBoundingClientRect();
      left -= calendarBounds.left;
      top -= calendarBounds.top;
      setPopoverPosition((current) => current?.left === left && current.top === top ? current : { left, top });
    };
    positionPopover();
    window.addEventListener("resize", positionPopover);
    window.addEventListener("scroll", positionPopover, true);
    return () => {
      window.removeEventListener("resize", positionPopover);
      window.removeEventListener("scroll", positionPopover, true);
    };
  }, [activeDate, customers.length]);

  function keepHoverOpen() {
    if (hoverCloseTimer.current !== null) window.clearTimeout(hoverCloseTimer.current);
    hoverCloseTimer.current = null;
  }

  function closeHoverSoon() {
    keepHoverOpen();
    hoverCloseTimer.current = window.setTimeout(() => setHoveredDate(null), 150);
  }

  return <section ref={calendarRef} className="diary-insight-card diary-calendar" aria-labelledby="installment-calendar-title" onMouseEnter={keepHoverOpen} onMouseLeave={closeHoverSoon} onKeyDown={(event) => { if (event.key === "Escape") { setSelectedDate(null); setHoveredDate(null); } }}>
    <div className="diary-insight-card__head"><div><h2 id="installment-calendar-title">Installment calendar</h2><p>Next month onward from the first approved receipt</p></div></div>
    <div className="diary-calendar__month-nav" aria-label="Calendar month">
      <button type="button" aria-label="Previous month" title="Previous month" disabled={loading || overview.month <= "1900-01"} onClick={() => onMonthChange(adjacentMonth(overview.month, -1))}><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m15 18-6-6 6-6" /></svg></button>
      <span aria-live="polite">{month.label}{loading ? " · Loading…" : ""}</span>
      <button type="button" aria-label="Next month" title="Next month" disabled={loading || overview.month >= "2199-12"} onClick={() => onMonthChange(adjacentMonth(overview.month, 1))}><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m9 6 6 6-6 6" /></svg></button>
    </div>
    <div className="diary-calendar__grid" role="group" aria-label={`${month.label} installment dates`}>
      {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((day) => <span className="diary-calendar__weekday" key={day}>{day}</span>)}
      {Array.from({ length: month.firstWeekday }, (_, index) => <span key={`blank-${index}`} aria-hidden="true" />)}
      {Array.from({ length: month.length }, (_, index) => {
        const day = index + 1;
        const date = dateKey(overview.month, day);
        const due = dueDates.get(date) ?? [];
        return <button key={date} ref={(node) => { if (node) dateButtons.current.set(date, node); else dateButtons.current.delete(date); }} type="button" onClick={() => { setSelectedDate(date); setHoveredDate(null); }} onMouseEnter={() => setHoveredDate(date)} onFocus={() => setHoveredDate(date)} className={`diary-calendar__day${date === overview.today ? " is-today" : ""}${date === activeDate ? " is-active" : ""}${due.length ? " has-due" : ""}`} aria-pressed={date === selectedDate} aria-label={`${date}, ${due.length} ${due.length === 1 ? "customer" : "customers"} scheduled`}>
          <span>{day}</span>{due.length > 0 && <small>{due.length}</small>}
        </button>;
      })}
    </div>
    <p className="diary-calendar__hint">Hover or select a date to see scheduled customers.</p>
    {activeDate && <div ref={popoverRef} className="diary-calendar__popover" style={{ left: popoverPosition?.left ?? 0, top: popoverPosition?.top ?? 0, visibility: popoverPosition ? "visible" : "hidden" }} onMouseEnter={keepHoverOpen} onMouseLeave={closeHoverSoon} role="region" aria-label={`Scheduled customers for ${activeDate}`}><div className="diary-calendar__popover-head"><div><strong>{activeDate === overview.today ? "Today" : activeDate}</strong><span>{customers.length} scheduled</span></div><button type="button" aria-label="Close calendar details" onClick={() => { setSelectedDate(null); setHoveredDate(null); }}><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M5 5 19 19M19 5 5 19" /></svg></button></div>
      {customers.length ? <ul>{customers.map((customer) => <li key={customer.id}><span><strong>{customer.name || customer.phone || "Customer"}</strong><small>{customer.phone || "No phone"} · started {startDateFormat.format(new Date(customer.startedAt))}</small></span><span className="diary-calendar__links"><button type="button" onClick={() => onOpenHistory(customer.id)}>History</button><Link href={`/dashboard/accounts/users?profile=${customer.id}`}>Profile</Link></span></li>)}</ul> : <p>No customers scheduled on this date.</p>}
      <p className="diary-calendar__note">Scheduled date only. Check History for recorded cash.</p>
    </div>}
  </section>;
}
