"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { CreateDistributorModal, CreateUserModal, CreatedDistributorCard, type CreatedDistributor } from "@/app/dashboard/accounts/accounts-screen";
import { useAuth } from "@/lib/auth-context";
import { formatMoney } from "@/lib/money";
import { Button, EmptyState, ErrorState, Input, Select, Spinner, StatusBadge } from "@/components/ui";
import {
  type DiaryEntry, type DiaryFilters, type DiaryPerson, type DiaryStatus,
  useApproveDiaryEntry, useCreateDiaryEntry, useDiaryCustomer, useDiaryCustomerSuggestions,
  useDiaryEntries, useDiaryOverview, useRejectDiaryEntry, useReverseDiaryEntry,
} from "@/features/diary/api";
import { InstallmentCalendar, MonthlyCollections, MonthlyRecords } from "./diary-month-panels";
import "./diary.css";

const istFormatter = new Intl.DateTimeFormat("en-IN", {
  dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata",
});

function formatIst(value: string): string {
  return istFormatter.format(new Date(value));
}

function toIstIso(local: string): string {
  return new Date(`${local}:00+05:30`).toISOString();
}

function initialIstDateTime(date = new Date()): string {
  const pieces = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).formatToParts(date);
  const value = (type: string) => pieces.find((piece) => piece.type === type)?.value ?? "00";
  return `${value("year")}-${value("month")}-${value("day")}T${value("hour")}:${value("minute")}`;
}

function personLabel(person: DiaryPerson): string {
  return person.name?.trim() || person.phone || person.id;
}

type Action = { kind: "approve" | "reject" | "reverse"; entry: DiaryEntry };

export default function DiaryPage() {
  const router = useRouter();
  const { account } = useAuth();
  const [filters, setFilters] = useState<DiaryFilters>({ page: 1, limit: 20 });
  const [search, setSearch] = useState("");
  const [action, setAction] = useState<Action | null>(null);
  const [historyId, setHistoryId] = useState<string | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [createAccountKind, setCreateAccountKind] = useState<"user" | "distributor" | null>(null);
  const [newDistributor, setNewDistributor] = useState<CreatedDistributor | null>(null);
  const [customerSearch, setCustomerSearch] = useState<string | null>(null);
  const [addedUserName, setAddedUserName] = useState<string | null>(null);
  const [createdReceipt, setCreatedReceipt] = useState<string | null>(null);
  const [selectedMonth, setSelectedMonth] = useState<string | null>(null);
  const [registerOpen, setRegisterOpen] = useState(true);
  const registerRef = useRef<HTMLElement>(null);
  const overview = useDiaryOverview(selectedMonth);
  const list = useDiaryEntries(filters);

  useEffect(() => {
    const timeout = window.setTimeout(() => {
      const query = search.trim() || undefined;
      setFilters((current) => current.query === query ? current : { ...current, query, page: 1 });
    }, 300);
    return () => window.clearTimeout(timeout);
  }, [search]);

  if (account?.role !== "ADMIN") {
    return <ErrorState message="Diary management is available to admins only." />;
  }

  function updateFilter(patch: Partial<DiaryFilters>) {
    setFilters((current) => ({ ...current, ...patch, page: 1 }));
  }

  function showRegister(patch: Partial<DiaryFilters> = {}) {
    setSearch(patch.query ?? "");
    setFilters({ page: 1, limit: 20, ...patch });
    setRegisterOpen(true);
    window.requestAnimationFrame(() => registerRef.current?.scrollIntoView({ block: "start" }));
  }

  return (
    <div className="diary-page mx-auto w-full max-w-7xl space-y-4">
      {createdReceipt && <p className="diary-success" role="status">Receipt {createdReceipt} recorded and approved.</p>}

      {overview.isLoading ? <div className="diary-loading"><Spinner className="h-5 w-5" /></div> : overview.isError ? (
        <ErrorState message={overview.error instanceof Error ? overview.error.message : "Could not load diary overview"} onRetry={() => void overview.refetch()} />
      ) : overview.data && (
        <div className="diary-top-grid"><InstallmentCalendar key={overview.data.month} overview={overview.data} loading={overview.isFetching} onMonthChange={setSelectedMonth} onOpenHistory={setHistoryId} /><MonthlyCollections key={overview.data.month} overview={overview.data} /><MonthlyRecords overview={overview.data} /></div>
      )}

      <div className="diary-action-grid">
        <section className="diary-action-card" aria-labelledby="start-diary-card-title"><div><h2 id="start-diary-card-title">Start a new diary</h2><p>Record a confirmed cash receipt for a customer.</p></div><Button type="button" id="start-diary" onClick={() => { setCreatedReceipt(null); setCustomerSearch(null); setAddedUserName(null); setShowCreate(true); }}>Start diary</Button><button type="button" className="diary-action-card__link" onClick={() => showRegister({ status: "PENDING" })}>Review pending entries {overview.data ? `(${overview.data.pendingCount})` : ""}</button></section>
        <section className="diary-recent" aria-labelledby="diary-recent-title"><div className="diary-recent__head"><div><h2 id="diary-recent-title">Recent activity</h2><p>Latest recorded and reviewed entries</p></div></div>
          {overview.data?.recentEntries.length ? <ul>{overview.data.recentEntries.map((entry) => <li key={entry.id}><div><button type="button" className="diary-recent__customer" onClick={() => setHistoryId(entry.customer.id)}>{personLabel(entry.customer)}</button><span>{entry.referenceCode} · updated {formatIst(entry.updatedAt)}</span></div><div className="diary-recent__right"><strong>{formatMoney(entry.amount)}</strong><StatusBadge status={entry.status} /></div><button type="button" className="diary-recent__open" onClick={() => showRegister({ query: entry.referenceCode })}>Find entry</button></li>)}</ul> : <p className="diary-recent__empty">{overview.isError ? "Recent activity is unavailable. Retry the overview above." : "No diary entries yet."}</p>}
        </section>
      </div>

      {showCreate && <CreateEntry customerSearch={customerSearch} addedUserName={addedUserName} onAddAccount={(kind) => { setCustomerSearch(null); setAddedUserName(null); setShowCreate(false); setCreateAccountKind(kind); }} onClose={() => setShowCreate(false)} onRecorded={(reference) => { setShowCreate(false); setCreatedReceipt(reference); }} />}
      {createAccountKind === "user" && <CreateUserModal onClose={() => { setCreateAccountKind(null); setShowCreate(true); }} onDone={(account) => { setCustomerSearch(account.phone ?? account.name ?? ""); setAddedUserName(account.name ?? account.phone ?? "User"); setCreateAccountKind(null); setShowCreate(true); }} />}
      {createAccountKind === "distributor" && <CreateDistributorModal onClose={() => { setCreateAccountKind(null); setShowCreate(true); }} onDone={(created) => { setCreateAccountKind(null); setNewDistributor(created); }} />}
      {newDistributor && <CreatedDistributorCard created={newDistributor} onClose={() => setNewDistributor(null)} onView={() => { const id = newDistributor.id; setNewDistributor(null); router.push(`/dashboard/accounts/distributors?profile=${id}`); }} />}

      <section ref={registerRef} id="entry-register" className="diary-panel" aria-labelledby="entries-heading">
        <div className={`diary-panel__head${registerOpen ? "" : " is-collapsed"}`}>
          <div><h2 id="entries-heading">Entry register</h2><p>Dates and times use India Standard Time.</p></div>
          <div className="diary-panel__controls">{registerOpen && <Button variant="secondary" size="sm" className="diary-panel__icon-button" aria-label="Refresh entry register" title="Refresh entry register" onClick={() => { void list.refetch(); void overview.refetch(); }}><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20 11a8 8 0 1 1-2.3-5.7" /><path d="M20 4v6h-6" /></svg></Button>}<Button variant="secondary" size="sm" className="diary-panel__icon-button diary-panel__toggle" aria-label={registerOpen ? "Minimize entry register" : "Expand entry register"} title={registerOpen ? "Minimize entry register" : "Expand entry register"} aria-expanded={registerOpen} aria-controls="diary-register-content" onClick={() => setRegisterOpen((open) => !open)}><svg className={registerOpen ? "" : "is-collapsed"} viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m5 15 7-7 7 7" /></svg></Button></div>
        </div>
        <div id="diary-register-content" hidden={!registerOpen}>
        <div className="diary-filters">
          <label>Search entries<Input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Customer, phone, or receipt" maxLength={100} /></label>
          <label>Status<Select value={filters.status ?? ""} onChange={(event) => updateFilter({ status: (event.target.value || undefined) as DiaryStatus | undefined })}>
            <option value="">All statuses</option><option value="PENDING">Pending</option><option value="APPROVED">Approved</option><option value="REJECTED">Rejected</option><option value="REVERSED">Reversed</option>
          </Select></label>
          <label>From<Input type="date" value={filters.from ?? ""} max={filters.to} onChange={(event) => updateFilter({ from: event.target.value || undefined })} /></label>
          <label>To<Input type="date" value={filters.to ?? ""} min={filters.from} onChange={(event) => updateFilter({ to: event.target.value || undefined })} /></label>
          <Button variant="secondary" size="sm" className="diary-filters__clear" onClick={() => { setSearch(""); setFilters({ page: 1, limit: 20 }); }}><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 7h16M7 12h10M10 17h4" /><path d="m17 15 4 4m0-4-4 4" /></svg>Clear filters</Button>
        </div>
        {list.isLoading ? <div className="diary-loading"><Spinner className="h-5 w-5" /></div> : list.isError ? (
          <ErrorState message={list.error instanceof Error ? list.error.message : "Could not load entries"} onRetry={() => void list.refetch()} />
        ) : list.data?.data.entries.length ? (
          <>
            <div className="diary-table-wrap"><table className="diary-table"><thead><tr><th>Receipt</th><th>Customer</th><th>Collector</th><th>Cash received</th><th>Amount</th><th>Status</th><th>Action</th></tr></thead><tbody>
              {list.data.data.entries.map((entry) => <tr key={entry.id}>
                <td><strong>{entry.referenceCode}</strong><small>{entry.notes || "No note"}</small></td>
                <td><button className="diary-link" onClick={() => setHistoryId(entry.customer.id)}>{personLabel(entry.customer)}</button><small>{entry.customer.phone}</small></td>
                <td>{entry.collectorDistributor ? personLabel(entry.collectorDistributor) : "Admin"}</td>
                <td>{formatIst(entry.cashReceivedAt)}</td>
                <td className="diary-amount">{formatMoney(entry.amount)}</td>
                <td><StatusBadge status={entry.status} /></td>
                <td><div className="diary-actions">
                  {entry.status === "PENDING" && <><Button size="sm" onClick={() => setAction({ kind: "approve", entry })}>Approve</Button><Button size="sm" variant="danger" onClick={() => setAction({ kind: "reject", entry })}>Reject</Button></>}
                  {entry.status === "APPROVED" && <Button size="sm" variant="secondary" onClick={() => setAction({ kind: "reverse", entry })}>Reverse</Button>}
                  {entry.status === "REJECTED" || entry.status === "REVERSED" ? <span className="diary-muted">{entry.reason || "Recorded"}</span> : null}
                </div></td>
              </tr>)}
            </tbody></table></div>
            <div className="diary-pagination"><span>{list.data.meta?.total ?? list.data.data.entries.length} records · Page {filters.page} of {list.data.meta?.totalPages ?? 1}</span><div><Button variant="secondary" size="sm" disabled={filters.page <= 1} onClick={() => setFilters((current) => ({ ...current, page: current.page - 1 }))}>Previous</Button><Button variant="secondary" size="sm" disabled={filters.page >= (list.data.meta?.totalPages ?? 1)} onClick={() => setFilters((current) => ({ ...current, page: current.page + 1 }))}>Next</Button></div></div>
          </>
        ) : <EmptyState title="No diary entries found" hint="Try another search, date, or status, or record a confirmed cash receipt." />}
        </div>
      </section>

      {action && <ReviewDialog action={action} onClose={() => setAction(null)} />}
      {historyId && <CustomerHistory id={historyId} onClose={() => setHistoryId(null)} />}
    </div>
  );
}

function DiaryCustomerSelect({ value, onChange, initialSearch, initiallyOpen }: { value: DiaryPerson | null; onChange: (person: DiaryPerson) => void; initialSearch: string; initiallyOpen: boolean }) {
  const [open, setOpen] = useState(initiallyOpen);
  const [search, setSearch] = useState(initialSearch);
  const rootRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const suggestions = useDiaryCustomerSuggestions(search, open);
  const options = suggestions.data?.pages.flatMap((page) => page.data.customers) ?? [];


  useEffect(() => {
    if (!open) return;
    searchRef.current?.focus();
    const closeOutside = (event: PointerEvent) => { if (!rootRef.current?.contains(event.target as Node)) setOpen(false); };
    document.addEventListener("pointerdown", closeOutside);
    return () => document.removeEventListener("pointerdown", closeOutside);
  }, [open]);

  return <div ref={rootRef} className="diary-customer-select">
    <button type="button" className="diary-customer-select__trigger" aria-label="Select customer" aria-haspopup="listbox" aria-expanded={open} onClick={() => { setOpen((current) => !current); }}><span>{value ? personLabel(value) : "Select an active customer"}</span><svg viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="m5 7.5 5 5 5-5" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" /></svg></button>
    {open && <div className="diary-customer-select__panel">
      <div className="diary-customer-select__search"><input ref={searchRef} type="search" aria-label="Search customers by name or phone" value={search} onChange={(event) => setSearch(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") event.preventDefault(); if (event.key === "Escape") { event.stopPropagation(); setOpen(false); } }} placeholder="Search by name or phone" /></div>
      <div className="diary-search-results" role="listbox" aria-label="Active customers" onScroll={(event) => { const list = event.currentTarget; if (list.scrollHeight - list.scrollTop - list.clientHeight < 80 && suggestions.hasNextPage && !suggestions.isFetchingNextPage) void suggestions.fetchNextPage(); }}>
        {options.map((item) => <button type="button" role="option" aria-selected={item.id === value?.id} key={item.id} onClick={() => { onChange(item); setOpen(false); }}>{personLabel(item)}</button>)}
        {suggestions.isPending && <p>Loading customers…</p>}
        {suggestions.isError && <p>Customer search failed. Close and reopen to retry.</p>}
        {!suggestions.isPending && !suggestions.isError && options.length === 0 && <p>No active customers found.</p>}
        {suggestions.isFetchingNextPage && <p>Loading more…</p>}
      </div>
    </div>}
  </div>;
}

function CreateEntry({ customerSearch, addedUserName, onAddAccount, onClose, onRecorded }: { customerSearch: string | null; addedUserName: string | null; onAddAccount: (kind: "user" | "distributor") => void; onClose: () => void; onRecorded: (reference: string) => void }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const create = useCreateDiaryEntry();
  const [customer, setCustomer] = useState<DiaryPerson | null>(null);
  const [showAccountMenu, setShowAccountMenu] = useState(false);
  const [amount, setAmount] = useState("");
  const [receivedAt, setReceivedAt] = useState(initialIstDateTime);
  const [dateBounds] = useState(() => {
    const now = new Date();
    return { min: initialIstDateTime(new Date(now.getTime() - 30 * 24 * 60 * 60_000 + 60_000)), max: initialIstDateTime(now) };
  });
  const [notes, setNotes] = useState("");
  const [confirming, setConfirming] = useState(false);
  const requestKey = useRef<string | null>(null);
  const history = useDiaryCustomer(customer?.id ?? null, 1);
  const hasEntries = (history.data?.meta?.total ?? history.data?.data.entries.length ?? 0) > 0;

  useEffect(() => {
    const dialog = dialogRef.current;
    dialog?.showModal();
    return () => { if (dialog?.open) dialog.close(); };
  }, []);

  function prepare(event: FormEvent) {
    event.preventDefault();
    if (customer && Number(amount) >= 1000 && Number(amount) <= 5000 && receivedAt) {
      requestKey.current = crypto.randomUUID();
      setConfirming(true);
    }
  }

  async function confirm() {
    if (!customer || create.isPending) return;
    try {
      const result = await create.mutateAsync({
        customerAccountId: customer.id, amount, cashReceivedAt: toIstIso(receivedAt),
        notes: notes.trim() || undefined, idempotencyKey: requestKey.current!, confirmed: true,
      }) as { entry: DiaryEntry };
      onRecorded(result.entry.referenceCode);
    } catch { /* error shown in the review step */ }
  }

  return <dialog ref={dialogRef} className="account-dialog diary-create-modal" aria-labelledby="start-diary-heading" onCancel={(event) => { event.preventDefault(); if (!create.isPending) onClose(); }} onClick={(event) => { if (event.target === event.currentTarget && !create.isPending) onClose(); }}>
    <div className="diary-create-modal__content">
      <div className="diary-create-modal__head"><div><p className="diary-eyebrow">Cash diary</p><h2 id="start-diary-heading">{confirming ? "Confirm cash received" : "Start a customer diary"}</h2><p>{confirming ? "Check this handover before recording it." : "Choose an active customer and record an actual cash installment."}</p></div><button type="button" aria-label="Close Start diary" disabled={create.isPending} onClick={onClose} className="diary-create-modal__close">×</button></div>
      {confirming ? <div className="diary-create-modal__body">
        <dl className="diary-create-modal__review"><div><dt>Customer</dt><dd>{customer && personLabel(customer)}</dd></div><div><dt>Amount</dt><dd>{formatMoney(amount)}</dd></div><div><dt>Received (IST)</dt><dd>{formatIst(toIstIso(receivedAt))}</dd></div></dl>
        <p className="diary-create-modal__help">This receipt will be approved immediately. Corrections require a reversal.</p>
        {create.isError && <p className="diary-error" role="alert">{create.error instanceof Error ? create.error.message : "Could not record receipt"}</p>}
        <div className="diary-create-modal__actions"><Button type="button" variant="secondary" disabled={create.isPending} onClick={() => { create.reset(); requestKey.current = null; setConfirming(false); }}>Edit details</Button><Button type="button" disabled={create.isPending} onClick={() => void confirm()}>{create.isPending ? "Recording…" : "Confirm and record"}</Button></div>
      </div> : <form onSubmit={prepare}>
        <div className="diary-create-modal__body">
          <div className="diary-create__steps" aria-label="Diary start steps"><span>1. Select customer</span><span>2. Enter cash receipt</span><span>3. Confirm</span></div>
          <div className="diary-create__form">
            <div className="diary-customer-search"><div className="diary-customer-search__heading"><label>Customer</label><div className="diary-create__account-shortcut"><button type="button" aria-expanded={showAccountMenu} aria-haspopup="menu" onClick={() => setShowAccountMenu((open) => !open)}><span aria-hidden="true">+</span> Add User/Distributor <span aria-hidden="true">⌄</span></button>{showAccountMenu && <div role="menu"><button type="button" role="menuitem" onClick={() => onAddAccount("user")}>Add User</button><button type="button" role="menuitem" onClick={() => onAddAccount("distributor")}>Add Distributor</button></div>}</div></div>{addedUserName && !customer && <p className="diary-create__added-user" role="status">{addedUserName} was added. Select them below to start the diary.</p>}<DiaryCustomerSelect value={customer} onChange={setCustomer} initialSearch={customerSearch ?? ""} initiallyOpen={customerSearch !== null} />
              {customer && <p className="diary-create__status" role="status">{history.isLoading ? "Checking this customer’s diary…" : history.isError ? "Could not check existing diary records. You can still record a cash receipt." : hasEntries ? "This customer already has diary entries. This receipt will add another." : "No diary entries yet. This receipt will start their diary."}</p>}
            </div>
            <div><label htmlFor="diary-amount">Amount (INR)</label><Input id="diary-amount" type="number" min="1000" max="5000" step="0.01" value={amount} onChange={(event) => setAmount(event.target.value)} placeholder="2000.00" aria-describedby="diary-amount-help" required /><small id="diary-amount-help" className="diary-field-note">Enter ₹1,000–₹5,000 for this cash receipt.</small></div>
            <div><label htmlFor="diary-date">Cash received (IST)</label><Input id="diary-date" type="datetime-local" value={receivedAt} min={dateBounds.min} max={dateBounds.max} onChange={(event) => setReceivedAt(event.target.value)} aria-describedby="diary-date-help" required /><small id="diary-date-help" className="diary-field-note">Use the actual receipt time, within the last 30 days.</small></div>
            <div className="diary-create__note"><label htmlFor="diary-note">Note (optional)</label><Input id="diary-note" value={notes} maxLength={500} onChange={(event) => setNotes(event.target.value)} placeholder="Cash handover details" /></div>
          </div>
        </div>
        <div className="diary-create-modal__actions"><Button type="button" variant="secondary" onClick={onClose}>Cancel</Button><Button type="submit" disabled={!customer || create.isPending}>Review cash installment</Button></div>
      </form>}
    </div>
  </dialog>;
}

function ReviewDialog({ action, onClose }: { action: Action; onClose: () => void }) {
  const approve = useApproveDiaryEntry();
  const reject = useRejectDiaryEntry();
  const reverse = useReverseDiaryEntry();
  const [reason, setReason] = useState("");
  const [done, setDone] = useState(false);
  const mutation = action.kind === "approve" ? approve : action.kind === "reject" ? reject : reverse;
  const title = action.kind === "approve" ? "Approve cash receipt" : action.kind === "reject" ? "Reject submission" : "Reverse approved receipt";

  async function submit() {
    if (mutation.isPending || (action.kind !== "approve" && reason.trim().length < 3)) return;
    try {
      if (action.kind === "approve") await approve.mutateAsync(action.entry.id);
      else if (action.kind === "reject") await reject.mutateAsync({ id: action.entry.id, reason: reason.trim() });
      else await reverse.mutateAsync({ id: action.entry.id, reason: reason.trim() });
      setDone(true);
    } catch { /* error shown below */ }
  }

  return <div className="diary-backdrop" role="presentation"><div className="diary-dialog" role="dialog" aria-modal="true" aria-labelledby="diary-review-title">
    <h3 id="diary-review-title">{done ? "Action recorded" : title}</h3>
    {done ? <p>The register and totals have been refreshed.</p> : <>
      <p><strong>{action.entry.referenceCode}</strong> · {personLabel(action.entry.customer)} · {formatMoney(action.entry.amount)} · cash received {formatIst(action.entry.cashReceivedAt)}.</p>
      {action.entry.notes && <p className="diary-dialog__note">Collector note: {action.entry.notes}</p>}
      {action.kind !== "approve" && <label className="diary-reason">Reason for {action.kind === "reject" ? "rejection" : "reversal"}<textarea value={reason} onChange={(event) => setReason(event.target.value)} minLength={3} maxLength={500} rows={3} required placeholder="Record the reason for the audit trail" /></label>}
      {action.kind === "reverse" && <p className="diary-warning">This corrects the record and removes the amount from approved totals. It does not record a cash refund. The receipt and reason remain in history.</p>}
      {mutation.isError && <p className="diary-error" role="alert">{mutation.error instanceof Error ? mutation.error.message : "Could not update entry"}</p>}
    </>}
    <div className="diary-dialog__actions"><Button variant="secondary" disabled={mutation.isPending} onClick={onClose}>{done ? "Close" : "Cancel"}</Button>{!done && <Button variant={action.kind === "approve" ? "primary" : "danger"} disabled={mutation.isPending || (action.kind !== "approve" && reason.trim().length < 3)} onClick={() => void submit()}>{mutation.isPending ? "Saving…" : title}</Button>}</div>
  </div></div>;
}

function CustomerHistory({ id, onClose }: { id: string; onClose: () => void }) {
  const [page, setPage] = useState(1);
  const query = useDiaryCustomer(id, page);
  return <div className="diary-backdrop" role="presentation"><div className="diary-dialog diary-dialog--wide" role="dialog" aria-modal="true" aria-labelledby="diary-history-title">
    <div className="diary-panel__head"><div><h3 id="diary-history-title">Customer history</h3>{query.data && <p>{personLabel(query.data.data.customer)} · Approved total {formatMoney(query.data.data.approvedTotal)}</p>}</div><Button variant="secondary" size="sm" onClick={onClose}>Close</Button></div>
    {query.isLoading ? <div className="diary-loading"><Spinner className="h-5 w-5" /></div> : query.isError ? <ErrorState message={query.error instanceof Error ? query.error.message : "Could not load history"} onRetry={() => void query.refetch()} /> : query.data?.data.entries.length ? <>
      <div className="diary-history-list">{query.data.data.entries.map((entry) => <article key={entry.id}><div><strong>{entry.referenceCode}</strong><span>{formatIst(entry.cashReceivedAt)} · {formatMoney(entry.amount)}</span></div><StatusBadge status={entry.status} /><p>{entry.notes || "No note"}</p>{entry.reason && <p>Reason: {entry.reason}</p>}{entry.auditEvents?.map((event) => <p className="diary-audit" key={event.id}>{event.action} · {formatIst(event.createdAt)} · actor {event.actorAccountId}</p>)}</article>)}</div>
      <div className="diary-pagination"><span>Page {page} of {query.data.meta?.totalPages ?? 1}</span><div><Button size="sm" variant="secondary" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</Button><Button size="sm" variant="secondary" disabled={page >= (query.data.meta?.totalPages ?? 1)} onClick={() => setPage(page + 1)}>Next</Button></div></div>
    </> : <EmptyState title="No entries for this customer" />}
  </div></div>;
}
