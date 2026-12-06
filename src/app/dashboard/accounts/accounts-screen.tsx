"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { useSearchParams } from "next/navigation";
import { useAccount, useAccounts, useCreateDistributor, useCreateUser, useDistributorSummary, useResendWelcomeEmail, useUpdateAccount, type AccountFilters } from "@/features/accounts/api";
import { ReferringDistributorSelect } from "@/features/accounts/referring-distributor-select";
import { useAuth } from "@/lib/auth-context";
import { ApiError } from "@/lib/api";
import { formatMoney } from "@/lib/money";
import { indianMobileE164, indianMobileInput } from "@/lib/indian-mobile";
import { Button, EmptyState, ErrorState, Input, Label, Select, Spinner } from "@/components/ui";
import type { AccountDetail as AccountDetailData, AccountStatus, AccountSummary, Role } from "@/lib/types";

const ROLES: Role[] = ["ADMIN", "COADMIN", "DISTRIBUTOR", "CUSTOMER"];
export type CreatedDistributor = { id: string; name: string; email: string | null; status: AccountStatus; welcomeEmailSent: boolean };

export type AccountsScreenMode = "all" | "users" | "distributors";

export function AccountsScreen({ mode }: { mode: AccountsScreenMode }) {
  return (
    <Suspense fallback={<div className="grid place-items-center py-20 text-on-surface-variant"><Spinner className="h-5 w-5" /></div>}>
      <AccountsPageRoute mode={mode} />
    </Suspense>
  );
}

function AccountsPageRoute({ mode }: { mode: AccountsScreenMode }) {
  const searchParams = useSearchParams();
  const roleParam = searchParams.get("role");
  return <AccountsPageInner key={`${mode}:${roleParam ?? ""}`} mode={mode} roleParam={roleParam} profileId={searchParams.get("profile")} />;
}

function AccountsPageInner({ mode, roleParam, profileId }: { mode: AccountsScreenMode; roleParam: string | null; profileId: string | null }) {
  const initialRole = mode === "users" ? "CUSTOMER" : mode === "distributors" ? "DISTRIBUTOR" : ROLES.includes(roleParam as Role) ? (roleParam as Role) : undefined;
  const [filters, setFilters] = useState<AccountFilters>({ role: initialRole });
  const [qInput, setQInput] = useState("");
  const [cursors, setCursors] = useState<string[]>([]);
  const cursor = cursors.at(-1);
  const [selectedId, setSelectedId] = useState<string | null>(profileId);
  const [showCreate, setShowCreate] = useState(false);
  const [showCreateUser, setShowCreateUser] = useState(false);
  const [createdDistributor, setCreatedDistributor] = useState<CreatedDistributor | null>(null);
  const [createdUser, setCreatedUser] = useState<AccountSummary | null>(null);

  const { data, isLoading, isError, error, refetch, isFetching } = useAccounts(filters, cursor);
  const accounts = data?.data.accounts ?? [];
  const meta = data?.meta;
  const title = mode === "users" ? "Users" : mode === "distributors" ? "Distributors" : "Accounts";
  const description = mode === "users" ? "View and add customer accounts." : mode === "distributors" ? "View distributors and add new accounts." : "Everyone with access — admins, distributors, and customers.";

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const q = qInput.trim() || undefined;
      if (filters.q === q) return;
      setFilters((current) => ({ ...current, q }));
      setCursors([]);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [qInput, filters.q]);

  function updateFilters(next: Partial<AccountFilters>) {
    setCursors([]);
    setFilters((f) => ({ ...f, ...next }));
  }

  function clearFilters() {
    setQInput("");
    setCursors([]);
    const routeRole = ROLES.includes(roleParam as Role) ? (roleParam as Role) : undefined;
    setFilters({ role: mode === "users" ? "CUSTOMER" : mode === "distributors" ? "DISTRIBUTOR" : routeRole });
  }

  return (
    <div className="mx-auto w-full max-w-[1440px]">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary">Admin operations</p>
          <h1 className="mt-1 font-display text-2xl font-bold text-on-surface">{title}</h1>
          <p className="mt-1 text-sm text-on-surface-variant">{description}</p>
        </div>
        {mode === "users" ? <Button onClick={() => setShowCreateUser(true)} className="w-full sm:w-auto">Add User</Button> : <Button onClick={() => setShowCreate(true)} className="w-full sm:w-auto">Add Distributor</Button>}
      </div>

      {mode === "all" && <div className="mt-5 grid grid-cols-2 gap-4 lg:grid-cols-4"><AccountMetric label="Total accounts" value={accounts.length} /><AccountMetric label="Distributors" value={accounts.filter((a) => a.role === "DISTRIBUTOR").length} /><AccountMetric label="Customers" value={accounts.filter((a) => a.role === "CUSTOMER").length} /><AccountMetric label="Pending review" value={accounts.filter((a) => a.status === "PENDING").length} /></div>}

      {showCreate && <CreateDistributorModal onClose={() => setShowCreate(false)} onDone={(created) => { setShowCreate(false); setCreatedDistributor(created); }} />}
      {createdDistributor && <CreatedDistributorCard created={createdDistributor} onClose={() => setCreatedDistributor(null)} onView={() => { setCreatedDistributor(null); setSelectedId(createdDistributor.id); }} />}
      {showCreateUser && <CreateUserModal onClose={() => setShowCreateUser(false)} onDone={(account) => { setShowCreateUser(false); setCreatedUser(account); }} />}
      {createdUser && <CreatedUserCard account={createdUser} onClose={() => setCreatedUser(null)} onView={() => { setCreatedUser(null); setSelectedId(createdUser.id); }} />}

      <div className={`accounts-modern__toolbar ${mode === "all" ? "accounts-modern__toolbar--all" : ""}`}>
        <label className="accounts-modern__search">
          <SearchIcon />
          <span className="sr-only">Search {title.toLowerCase()}</span>
          <input value={qInput} onChange={(event) => setQInput(event.target.value)} placeholder="Search by name, email or phone" />
        </label>
        {mode === "all" && <select aria-label="Filter by role" value={filters.role ?? ""} onChange={(event) => updateFilters({ role: (event.target.value || undefined) as Role | undefined })}>
          <option value="">All roles</option><option value="ADMIN">Admin</option><option value="COADMIN">Co-admin</option><option value="DISTRIBUTOR">Distributor</option><option value="CUSTOMER">User</option>
        </select>}
        <select aria-label="Filter by status" value={filters.status ?? ""} onChange={(event) => updateFilters({ status: (event.target.value || undefined) as AccountStatus | undefined })}>
          <option value="">All statuses</option><option value="ACTIVE">Active</option><option value="PENDING">Pending</option><option value="SUSPENDED">Suspended</option><option value="CLOSED">Closed</option>
        </select>
        <button type="button" className="accounts-modern__refresh" aria-label={`Refresh ${title.toLowerCase()}`} onClick={() => void refetch()} disabled={isFetching}><RefreshIcon /></button>
        <button type="button" className="accounts-modern__clear" onClick={clearFilters}>Clear filters</button>
      </div>

      <div className="accounts-modern__table-card">
        {isLoading ? <div className="accounts-modern__loading"><Spinner className="h-5 w-5" />Loading {title.toLowerCase()}…</div>
          : isError ? <ErrorState message={error instanceof Error ? error.message : "Could not load accounts"} onRetry={refetch} />
          : accounts.length === 0 ? <EmptyState title={`No ${title.toLowerCase()} found`} hint="Try clearing a filter or searching again." />
          : <>
            <div className="accounts-modern__table-scroll"><table>
              <thead><tr><th>Account</th><th>Contact</th>{mode === "all" && <th>Role</th>}<th>Status</th><th>Joined</th><th className="is-action">Actions</th></tr></thead>
              <tbody>{accounts.map((a) => { const name = a.name ?? a.email ?? a.phone ?? "Unnamed account"; return <tr key={a.id}>
                <td><button type="button" className="accounts-modern__person" onClick={() => setSelectedId(a.id)}><span>{accountInitials(name)}</span><strong>{name}</strong></button>{a.distributor && <small>{a.distributor.businessName}</small>}</td>
                <td><span>{a.email ?? "Not provided"}</span><small>{a.phone ?? "Not provided"}</small></td>
                {mode === "all" && <td className="capitalize">{a.role === "CUSTOMER" ? "user" : a.role.toLowerCase()}</td>}
                <td><StatusPill status={a.status} /></td>
                <td>{formatAccountListDate(a.createdAt)}</td>
                <td className="is-action"><button type="button" className="accounts-modern__view" onClick={() => setSelectedId(a.id)}>View <ChevronRightIcon /></button></td>
              </tr>; })}</tbody>
            </table></div>
            <div className="accounts-modern__mobile-list">{accounts.map((a) => { const name = a.name ?? a.email ?? a.phone ?? "Unnamed account"; return <button type="button" key={a.id} className="accounts-modern__mobile-card" onClick={() => setSelectedId(a.id)}><span className="accounts-modern__avatar">{accountInitials(name)}</span><span className="accounts-modern__mobile-copy"><strong>{name}</strong><small>{a.email ?? a.phone ?? "Not provided"}</small><em>{mode === "all" ? `${a.role.toLowerCase()} · ` : ""}Joined {formatAccountListDate(a.createdAt)}</em></span><span className="accounts-modern__mobile-side"><StatusPill status={a.status} /><ChevronRightIcon /></span></button>; })}</div>
            <div className="accounts-modern__footer"><span>Showing {accounts.length} {title.toLowerCase()}</span><div><button type="button" disabled={!cursors.length} onClick={() => setCursors((current) => current.slice(0, -1))}>Previous</button><span>{cursors.length + 1}</span><button type="button" disabled={!meta?.hasMore || isFetching} onClick={() => meta?.cursor && setCursors((current) => [...current, meta.cursor!])}>Next</button></div></div>
          </>}
      </div>
      {selectedId && <AccountModal key={selectedId} accountId={selectedId} onClose={() => setSelectedId(null)} />}
    </div>
  );
}

function StatusPill({ status }: { status: AccountStatus }) {
  return <span className={`accounts-modern__status accounts-modern__status--${status.toLowerCase()}`}><i />{status.toLowerCase()}</span>;
}

function accountInitials(name: string) {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join("").toUpperCase() || "A";
}

function formatAccountListDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : new Intl.DateTimeFormat("en-IN", { day: "2-digit", month: "short", year: "numeric" }).format(date);
}

function SearchIcon() {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><circle cx="10.8" cy="10.8" r="6.8" /><path d="m16 16 4.5 4.5" strokeLinecap="round" /></svg>;
}

function RefreshIcon() {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M20 11a8 8 0 0 0-14.8-4L3 10M3 5v5h5M4 13a8 8 0 0 0 14.8 4L21 14m0 5v-5h-5" strokeLinecap="round" strokeLinejoin="round" /></svg>;
}

function ChevronRightIcon() {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="m9 5 7 7-7 7" strokeLinecap="round" strokeLinejoin="round" /></svg>;
}

function AccountMetric({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-xl border border-outline-variant bg-surface-container-lowest p-4">
      <p className="text-sm text-on-surface-variant">{label}</p>
      <p className="mt-1 font-display text-2xl font-bold text-on-surface">{value}</p>
    </div>
  );
}

export function CreateDistributorModal({ onClose, onDone }: { onClose: () => void; onDone: (created: CreatedDistributor) => void }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const create = useCreateDistributor();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [businessName, setBusinessName] = useState("");
  const [territory, setTerritory] = useState("");
  const [referrer, setReferrer] = useState<{ id: string; name: string } | null>(null);
  const [initialStatus, setInitialStatus] = useState<"ACTIVE" | "PENDING">("ACTIVE");
  const [creditEnabled, setCreditEnabled] = useState(false);
  const [creditLimit, setCreditLimit] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    dialog?.showModal();
    return () => { if (dialog?.open) dialog.close(); };
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const normalizedPhone = indianMobileE164(phone);
    if (!normalizedPhone) { setError("Enter a valid 10-digit mobile number."); return; }
    try {
      const result = await create.mutateAsync({
        name: name.trim(),
        email: email.trim().toLowerCase(),
        phone: normalizedPhone,
        businessName: businessName.trim(),
        territory: territory.trim() || undefined,
        referredByAccountId: referrer?.id,
        status: initialStatus,
        credit: creditEnabled ? { enabled: true, limit: creditLimit.trim() } : undefined,
      });
      onDone({ id: result.account.id, name: result.account.name ?? name.trim(), email: result.account.email, status: result.account.status, welcomeEmailSent: Boolean(result.welcomeEmailSent) });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not add this distributor");
    }
  }

  return (
    <dialog ref={dialogRef} onCancel={(event) => { event.preventDefault(); if (!create.isPending) onClose(); }} aria-labelledby="add-distributor-title" className="account-dialog m-auto max-h-[calc(100dvh-1rem)] w-[calc(100%-1rem)] max-w-2xl overflow-y-auto rounded-2xl border border-outline-variant bg-surface-container-lowest p-0 text-on-surface shadow-2xl backdrop:bg-black/50 sm:max-h-[calc(100dvh-3rem)] sm:w-[calc(100%-3rem)]">
      <div className="sticky top-0 z-10 flex items-start justify-between gap-4 border-b border-outline-variant bg-surface-container-lowest px-4 py-4 sm:px-6">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">Accounts</p>
          <h2 id="add-distributor-title" className="mt-1 font-display text-xl font-bold text-on-surface">Add Distributor</h2>
        </div>
        <button type="button" onClick={onClose} disabled={create.isPending} aria-label="Close Add Distributor" className="rounded-md px-2 text-2xl leading-none text-on-surface-variant hover:text-on-surface focus-visible:outline-2 focus-visible:outline-primary disabled:opacity-50">×</button>
      </div>

      <form onSubmit={submit}>
        <div className="space-y-5 px-4 py-5 sm:px-6">
          <p className="text-xs text-on-surface-variant">Fields marked <span className="font-semibold text-red-600">*</span> are required.</p>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div><Label>Name <span className="text-red-600">*</span></Label><Input aria-label="Distributor name" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} required /></div>
            <div><Label>Business name <span className="text-red-600">*</span></Label><Input aria-label="Business name" value={businessName} onChange={(e) => setBusinessName(e.target.value)} required /></div>
            <div><Label>Login email <span className="text-red-600">*</span></Label><Input aria-label="Login email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="owner@example.com" required /></div>
            <div><Label>Mobile number <span className="text-red-600">*</span></Label><Input aria-label="Distributor mobile number" type="tel" autoComplete="tel-national" inputMode="numeric" pattern="[6-9][0-9]{9}" title="Enter a 10-digit mobile number" value={phone} onChange={(e) => setPhone(indianMobileInput(e.target.value))} placeholder="9876543210" required /></div>
          </div>

          <div className="border-t border-outline-variant pt-5">
            <h3 className="font-medium text-on-surface">Optional details</h3>
            <div className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div><Label>Territory</Label><Input aria-label="Territory" value={territory} onChange={(e) => setTerritory(e.target.value)} placeholder="City or region" /></div>
              <div><Label>Starting status</Label><Select aria-label="Starting status" value={initialStatus} onChange={(e) => setInitialStatus(e.target.value as "ACTIVE" | "PENDING")}><option value="ACTIVE">Active</option><option value="PENDING">Pending</option></Select><p className="mt-1 text-xs text-on-surface-variant">{initialStatus === "ACTIVE" ? "Send the welcome link now." : "Send the welcome link when activated."}</p></div>
            </div>
            <div className="mt-4">
              <Label>Referred by distributor</Label>
              <ReferringDistributorSelect value={referrer} onChange={setReferrer} />
            </div>
          </div>

          <div className="border-t border-outline-variant pt-5">
            <div className="flex items-center justify-between gap-4 rounded-lg border border-outline-variant bg-surface-container-high px-3 py-3 text-sm text-on-surface">
              <div><span className="font-medium">Enable 30-day credit</span><span className="mt-0.5 block text-xs text-on-surface-variant">Set a credit limit now, or add credit later from the account.</span></div>
              <button type="button" role="switch" aria-label="Enable 30-day credit" aria-checked={creditEnabled} onClick={() => setCreditEnabled((current) => !current)} className={`relative h-6 w-11 shrink-0 rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${creditEnabled ? "bg-primary" : "bg-outline"}`}>
                <span className={`absolute top-1 left-0 h-4 w-4 rounded-full bg-white shadow-sm transition-transform ${creditEnabled ? "translate-x-6" : "translate-x-1"}`} />
              </button>
            </div>
            {creditEnabled && <div className="mt-3 sm:max-w-xs"><Label>Credit limit <span className="text-red-600">*</span></Label><Input aria-label="Credit limit" value={creditLimit} onChange={(e) => setCreditLimit(e.target.value)} inputMode="decimal" pattern="[0-9]{1,12}(\.[0-9]{1,2})?" title="Enter an amount such as 50000.00" placeholder="50000.00" required /></div>}
          </div>
          {error && <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
        </div>
        <div className="sticky bottom-0 flex flex-col-reverse gap-2 border-t border-outline-variant bg-surface-container-lowest px-4 py-4 sm:flex-row sm:justify-end sm:px-6">
          <Button type="button" variant="secondary" onClick={onClose} disabled={create.isPending} className="w-full sm:w-auto">Cancel</Button>
          <Button type="submit" disabled={create.isPending || !name.trim() || !email.trim() || !phone.trim() || !businessName.trim() || (creditEnabled && !creditLimit.trim())} className="w-full sm:w-auto">{create.isPending ? "Adding distributor…" : "Add Distributor"}</Button>
        </div>
      </form>
    </dialog>
  );
}

export function CreatedDistributorCard({ created, onClose, onView }: { created: CreatedDistributor; onClose: () => void; onView: () => void }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const isPending = created.status !== "ACTIVE";
  const message = isPending
    ? "A login email and password setup link will be sent when the account is active."
    : created.welcomeEmailSent
      ? `A login email and password setup link were sent to ${created.email}.`
      : "The account was created, but the login email could not be sent. Open the account to resend the welcome email.";
  const messageColor = isPending ? "text-amber-700" : created.welcomeEmailSent ? "text-emerald-700" : "text-red-700";

  useEffect(() => {
    const dialog = dialogRef.current;
    dialog?.showModal();
    return () => { if (dialog?.open) dialog.close(); };
  }, []);

  return (
    <dialog ref={dialogRef} onCancel={(event) => { event.preventDefault(); onClose(); }} onClick={(event) => { if (event.target === event.currentTarget) onClose(); }} aria-labelledby="created-distributor-title" aria-describedby="created-distributor-message" className="m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl border border-outline-variant bg-surface-container-lowest p-0 text-on-surface shadow-2xl backdrop:bg-black/50">
      <div className="relative px-5 pb-5 pt-7 text-center sm:px-8 sm:pb-7 sm:pt-9">
        <button type="button" onClick={onClose} aria-label="Close success card" className="absolute right-3 top-3 grid h-8 w-8 place-items-center rounded-lg text-on-surface-variant transition-colors hover:bg-surface-container-high hover:text-on-surface focus-visible:outline-2 focus-visible:outline-primary"><svg viewBox="0 0 20 20" fill="none" aria-hidden="true" className="h-4 w-4"><path d="m5 5 10 10M15 5 5 15" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" /></svg></button>
        <div className="account-success-icon mx-auto grid h-16 w-16 place-items-center rounded-full bg-emerald-100 text-emerald-700">
          <svg viewBox="0 0 36 36" fill="none" aria-hidden="true" className="h-9 w-9"><path className="account-success-check" d="m8 18 7 7L28 11" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </div>
        <h2 id="created-distributor-title" className="mt-5 font-display text-xl font-semibold text-emerald-800">Distributor added successfully</h2>
        <p className="mt-1 break-words text-sm font-medium text-on-surface">{created.name}</p>
        <p id="created-distributor-message" className={`mt-3 text-xs leading-5 sm:text-[13px] ${messageColor}`}>{message}</p>
        <div className="mt-6 flex justify-center">
          <Button type="button" onClick={onView} className="flex w-full items-center justify-center gap-2 sm:w-auto"><svg aria-hidden="true" viewBox="0 0 20 20" fill="none" className="h-4 w-4"><circle cx="10" cy="6" r="3" stroke="currentColor" strokeWidth="1.6" /><path d="M4 17v-1.2A4.8 4.8 0 0 1 8.8 11h2.4a4.8 4.8 0 0 1 4.8 4.8V17H4Z" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" /></svg>Open profile</Button>
        </div>
      </div>
    </dialog>
  );
}

export function CreateUserModal({ onClose, onDone }: { onClose: () => void; onDone: (account: AccountSummary) => void }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const create = useCreateUser();
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [referrer, setReferrer] = useState<{ id: string; name: string } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    dialog?.showModal();
    return () => { if (dialog?.open) dialog.close(); };
  }, []);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    const normalizedPhone = indianMobileE164(phone);
    if (!normalizedPhone) { setError("Enter a valid 10-digit mobile number."); return; }
    try {
      const result = await create.mutateAsync({ name: name.trim(), phone: normalizedPhone, referredByAccountId: referrer?.id });
      onDone(result.account);
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "Could not add this user");
    }
  }

  return <dialog ref={dialogRef} onCancel={(event) => { event.preventDefault(); if (!create.isPending) onClose(); }} aria-labelledby="add-user-title" className="account-dialog m-auto max-h-[calc(100dvh-1rem)] w-[calc(100%-1rem)] max-w-2xl overflow-y-auto rounded-2xl border border-outline-variant bg-surface-container-lowest p-0 text-on-surface shadow-2xl backdrop:bg-black/50 sm:max-h-[calc(100dvh-3rem)] sm:w-[calc(100%-3rem)]">
    <div className="sticky top-0 z-10 flex items-start justify-between gap-4 border-b border-outline-variant bg-surface-container-lowest px-4 py-4 sm:px-6">
      <div><p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">Accounts</p><h2 id="add-user-title" className="mt-1 font-display text-xl font-bold text-on-surface">Add User</h2></div>
      <button type="button" onClick={onClose} disabled={create.isPending} aria-label="Close Add User" className="rounded-md px-2 text-2xl leading-none text-on-surface-variant hover:text-on-surface focus-visible:outline-2 focus-visible:outline-primary disabled:opacity-50">×</button>
    </div>
    <form onSubmit={submit}>
      <div className="space-y-5 px-4 py-5 sm:px-6">
        <p className="text-xs text-on-surface-variant">Fields marked <span className="font-semibold text-red-600">*</span> are required.</p>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div><Label>Name <span className="text-red-600">*</span></Label><Input aria-label="User name" autoComplete="name" value={name} onChange={(event) => setName(event.target.value)} maxLength={120} required /></div>
          <div><Label>Mobile number <span className="text-red-600">*</span></Label><Input aria-label="User mobile number" type="tel" autoComplete="tel-national" inputMode="numeric" pattern="[6-9][0-9]{9}" title="Enter a 10-digit mobile number" value={phone} onChange={(event) => setPhone(indianMobileInput(event.target.value))} placeholder="9876543210" required /></div>
        </div>
        <div className="border-t border-outline-variant pt-5"><Label>Referred by distributor (optional)</Label><ReferringDistributorSelect value={referrer} onChange={setReferrer} /><p className="mt-2 text-xs text-on-surface-variant">Leave blank for a direct user account.</p></div>
        {error && <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
      </div>
      <div className="sticky bottom-0 flex flex-col-reverse gap-2 border-t border-outline-variant bg-surface-container-lowest px-4 py-4 sm:flex-row sm:justify-end sm:px-6">
        <Button type="button" variant="secondary" onClick={onClose} disabled={create.isPending} className="w-full sm:w-auto">Cancel</Button>
        <Button type="submit" disabled={create.isPending || !name.trim() || !phone.trim()} className="w-full sm:w-auto">{create.isPending ? "Adding user…" : "Add User"}</Button>
      </div>
    </form>
  </dialog>;
}

export function CreatedUserCard({ account, onClose, onView, onStartDiary }: { account: AccountSummary; onClose: () => void; onView?: () => void; onStartDiary?: () => void }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = dialogRef.current;
    dialog?.showModal();
    return () => { if (dialog?.open) dialog.close(); };
  }, []);
  return <dialog ref={dialogRef} onCancel={(event) => { event.preventDefault(); onClose(); }} onClick={(event) => { if (event.target === event.currentTarget) onClose(); }} aria-labelledby="created-user-title" className="m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl border border-outline-variant bg-surface-container-lowest p-0 text-on-surface shadow-2xl backdrop:bg-black/50">
    <div className="relative px-5 pb-5 pt-7 text-center sm:px-8 sm:pb-7 sm:pt-9">
      <button type="button" onClick={onClose} aria-label="Close success card" className="absolute right-3 top-3 grid h-8 w-8 place-items-center rounded-lg text-on-surface-variant hover:bg-surface-container-high focus-visible:outline-2 focus-visible:outline-primary">×</button>
      <div className="account-success-icon mx-auto grid h-16 w-16 place-items-center rounded-full bg-emerald-100 text-emerald-700"><svg viewBox="0 0 36 36" fill="none" aria-hidden="true" className="h-9 w-9"><path className="account-success-check" d="m8 18 7 7L28 11" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" /></svg></div>
      <h2 id="created-user-title" className="mt-5 font-display text-xl font-semibold text-emerald-800">User added successfully</h2>
      <p className="mt-1 break-words text-sm font-medium text-on-surface">{account.name}</p>
      <p className="mt-3 text-xs leading-5 text-emerald-700 sm:text-[13px]">The user is active and ready for a diary entry.</p>
      <div className="mt-6 flex justify-center">{onStartDiary ? <Button type="button" onClick={onStartDiary} className="w-full sm:w-auto">Start diary</Button> : onView ? <Button type="button" onClick={onView} className="w-full sm:w-auto">Open profile</Button> : null}</div>
    </div>
  </dialog>;
}

function AccountModal({ accountId, onClose }: { accountId: string; onClose: () => void }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const detail = useAccount(accountId);

  useEffect(() => {
    const dialog = dialogRef.current;
    dialog?.showModal();
    return () => { if (dialog?.open) dialog.close(); };
  }, []);

  return (
    <dialog ref={dialogRef} onCancel={(event) => { event.preventDefault(); onClose(); }} aria-label="Account details" className="account-dialog m-auto max-h-[calc(100vh-2rem)] w-[calc(100%-2rem)] max-w-2xl overflow-y-auto rounded-2xl border border-outline-variant bg-surface-container-lowest p-0 text-on-surface shadow-2xl backdrop:bg-black/50">
      {detail.isLoading ? <div className="grid place-items-center p-16"><Spinner className="h-6 w-6" /></div>
        : detail.isError ? <div className="p-6"><ErrorState message={detail.error instanceof Error ? detail.error.message : "Could not load account"} onRetry={detail.refetch} /><div className="mt-4 text-right"><Button variant="secondary" onClick={onClose}>Close</Button></div></div>
        : detail.data ? <AccountDetail account={detail.data.account} onClose={onClose} /> : null}
    </dialog>
  );
}

function formatAccountDate(value: string | null) {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" });
}

function DetailField({ label, value }: { label: string; value: string | number | null | undefined }) {
  return <div className="min-w-0"><dt className="text-xs font-medium text-on-surface-variant">{label}</dt><dd className="mt-1 break-words text-sm font-medium text-on-surface">{value ?? "—"}</dd></div>;
}

function AssociationCard({ title, children }: { title: string; children: React.ReactNode }) {
  return <div className="rounded-xl border border-outline-variant bg-surface-container-lowest p-4"><h4 className="font-display text-sm font-semibold text-on-surface">{title}</h4><dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3">{children}</dl></div>;
}

function AssociationValue({ label, value, note }: { label: string; value: string | number; note?: string }) {
  return <div className="min-w-0"><dt className="text-xs text-on-surface-variant">{label}</dt><dd className="mt-1 break-words font-display text-lg font-semibold text-on-surface">{value}</dd>{note && <p className="mt-0.5 text-[11px] text-on-surface-variant">{note}</p>}</div>;
}

function DistributorAssociations({ accountId }: { accountId: string }) {
  const summary = useDistributorSummary(accountId, true);
  if (summary.isLoading) return <div className="grid place-items-center border-b border-outline-variant py-8"><Spinner className="h-5 w-5" /></div>;
  if (summary.isError || !summary.data) return <div className="border-b border-outline-variant py-5"><ErrorState message="Could not load distributor activity" onRetry={summary.refetch} /></div>;
  const data = summary.data.summary;
  const countAndAmount = (entry: { count: number; amount: string }) => `${entry.count} · ${formatMoney(entry.amount)}`;

  return <section aria-labelledby="distributor-activity-title" className="border-b border-outline-variant py-5">
    <h3 id="distributor-activity-title" className="font-display text-base font-semibold text-on-surface">Distributor activity</h3>
    <p className="mt-1 text-xs text-on-surface-variant">Current totals linked to this distributor. Order values include paid, non-cancelled orders only.</p>
    <div className="mt-4 grid gap-3 sm:grid-cols-2">
      <AssociationCard title="Customers and referrals">
        <AssociationValue label="Linked customers" value={data.customers.linked} />
        <AssociationValue label="Active relationships" value={data.customers.active} />
        <AssociationValue label="Referred customers" value={data.customers.referred} />
        <AssociationValue label="Referred distributors" value={data.customers.distributorsReferred} />
      </AssociationCard>
      <AssociationCard title="Inventory">
        <AssociationValue label="Products in stock list" value={data.inventory.products} />
        <AssociationValue label="On-hand units" value={data.inventory.onHandUnits} />
        <AssociationValue label="Available units" value={data.inventory.availableUnits} />
      </AssociationCard>
      <AssociationCard title="Orders">
        <AssociationValue label="Stock purchases" value={data.orders.purchases} note="Non-cancelled orders" />
        <AssociationValue label="Paid purchase value" value={formatMoney(data.orders.paidPurchaseValue)} />
        <AssociationValue label="Customer sales" value={data.orders.sales} note="Non-cancelled orders" />
        <AssociationValue label="Paid sales value" value={formatMoney(data.orders.paidSalesValue)} />
      </AssociationCard>
      <AssociationCard title="30-day credit">
        {data.credit ? <>
          <AssociationValue label="Credit limit" value={formatMoney(data.credit.limit)} />
          <AssociationValue label="Outstanding" value={formatMoney(data.credit.balance)} />
          <AssociationValue label="Available" value={formatMoney(data.credit.available)} />
          <AssociationValue label="Overdue charges" value={data.credit.overdueCount} />
          <AssociationValue label="Overdue amount" value={formatMoney(data.credit.overdueAmount)} />
          <AssociationValue label="Term" value={`${data.credit.termDays} days`} />
          <AssociationValue label="Status" value={data.credit.status.toLowerCase()} />
        </> : <p className="col-span-2 text-sm text-on-surface-variant">Credit is not enabled.</p>}
      </AssociationCard>
      <AssociationCard title="Settlements">
        <AssociationValue label="Held payables" value={countAndAmount(data.settlements.held)} note="Count · amount" />
        <AssociationValue label="Ready to pay" value={countAndAmount(data.settlements.payable)} note="Count · amount" />
        <AssociationValue label="Paid payables" value={countAndAmount(data.settlements.paid)} note="Count · amount" />
        <AssociationValue label="Payouts" value={countAndAmount(data.settlements.payouts)} note="Count · amount" />
      </AssociationCard>
      <AssociationCard title="Diary collections">
        <AssociationValue label="Pending" value={countAndAmount(data.diary.pending)} note="Count · amount" />
        <AssociationValue label="Approved" value={countAndAmount(data.diary.approved)} note="Count · amount" />
        <AssociationValue label="Rejected" value={countAndAmount(data.diary.rejected)} note="Count · amount" />
        <AssociationValue label="Reversed" value={countAndAmount(data.diary.reversed)} note="Count · amount" />
      </AssociationCard>
    </div>
  </section>;
}

function AccountDetail({ account, onClose }: { account: AccountDetailData; onClose: () => void }) {
  const { account: currentAdmin } = useAuth();
  const isSelf = currentAdmin?.id === account.id;
  const update = useUpdateAccount(account.id);
  const resendWelcome = useResendWelcomeEmail(account.id);
  const [status, setStatus] = useState<AccountStatus>(account.status);
  const [email, setEmail] = useState(account.email ?? "");
  const [territory, setTerritory] = useState(account.distributor?.territory ?? "");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    try {
      const emailChanged = account.role === "DISTRIBUTOR" && email.trim().toLowerCase() !== account.email;
      const result = await update.mutateAsync({
        status: !isSelf && status !== account.status ? status : undefined,
        email: emailChanged ? email.trim().toLowerCase() : undefined,
        territory: account.role === "DISTRIBUTOR" ? territory || undefined : undefined,
      });
      const activated = account.role === "DISTRIBUTOR" && account.status !== "ACTIVE" && result.account.status === "ACTIVE";
      if (activated && !result.account.email) {
        setNotice("Account activated. Assign a login email to send the welcome link.");
      } else if (emailChanged && result.account.status !== "ACTIVE") {
        setNotice("Login email saved. A welcome link will be sent when the account is activated.");
      } else if (emailChanged || activated) setNotice(result.welcomeEmailSent
        ? "Account saved. A new welcome link was sent."
        : "Account saved, but the welcome email could not be sent. Use Resend welcome email below.");
      else setNotice("Changes saved.");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not save changes");
    }
  }

  async function resend() {
    setError(null);
    setNotice(null);
    try {
      await resendWelcome.mutateAsync();
      setNotice("Welcome email sent to the saved login address.");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not resend the welcome email");
    }
  }

  return (
    <div className="p-5 sm:p-7">
      <div className="flex items-start justify-between gap-4 border-b border-outline-variant pb-5">
        <div className="flex min-w-0 items-center gap-3">
          <div className="grid h-12 w-12 shrink-0 place-items-center overflow-hidden rounded-full bg-surface-container-high text-sm font-semibold text-on-surface-variant">
            {account.avatarUrl ? <Image src={account.avatarUrl} alt="" width={48} height={48} unoptimized className="h-full w-full object-cover" /> : (account.name ?? account.email ?? account.phone ?? "?").slice(0, 2).toUpperCase()}
          </div>
          <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">Account details</p>
          <h2 id="account-detail-title" className="mt-1 break-words font-display text-xl font-bold text-on-surface">{account.name ?? "Unnamed account"}</h2>
          <div className="mt-2"><StatusPill status={account.status} /></div>
          </div>
        </div>
        <button type="button" onClick={onClose} aria-label="Close account details" className="rounded-md px-2 text-2xl leading-none text-on-surface-variant hover:text-on-surface focus-visible:outline-2 focus-visible:outline-primary">
          ×
        </button>
      </div>

      <dl className="grid grid-cols-1 gap-x-6 gap-y-4 border-b border-outline-variant py-5 sm:grid-cols-2">
        <DetailField label="Role" value={account.role === "COADMIN" ? "Co-admin" : account.role.toLowerCase().replace(/^./, (c) => c.toUpperCase())} />
        <DetailField label="Joined" value={formatAccountDate(account.createdAt)} />
        <DetailField label="Email" value={account.email} />
        <DetailField label="Phone" value={account.phone} />
        <DetailField label="Last login" value={formatAccountDate(account.lastLoginAt)} />
        <DetailField label="Referred by" value={account.referredBy?.businessName ?? account.referredBy?.name ?? "No referral"} />
        {account.role === "DISTRIBUTOR" && <DetailField label="Customers referred" value={account.referredCustomerCount ?? 0} />}
      </dl>

      {account.distributor && (
        <dl className="grid grid-cols-1 gap-x-6 gap-y-4 border-b border-outline-variant py-5 sm:grid-cols-2">
          <DetailField label="Business" value={account.distributor.businessName} />
          <DetailField label="Territory" value={account.distributor.territory} />
          <DetailField label="Referral code" value={account.distributor.referralCode} />
          <DetailField label="Onboarded" value={formatAccountDate(account.distributor.onboardedAt)} />
        </dl>
      )}

      {account.role === "DISTRIBUTOR" && <DistributorAssociations accountId={account.id} />}

      {account.role === "DISTRIBUTOR" && <Link href={`/dashboard/accounts/${account.id}/credit`} className="mt-5 flex items-center justify-between rounded-md border border-primary/25 bg-primary/5 px-3 py-2.5 text-sm font-medium text-primary hover:bg-primary/10"><span>Credit account</span><span aria-hidden>→</span></Link>}

      <form onSubmit={save} className="mt-5 space-y-3">
        <h3 className="font-display text-base font-semibold text-on-surface">Account settings</h3>
        <div>
          <Label>Status</Label>
          <Select value={status} disabled={isSelf} onChange={(e) => setStatus(e.target.value as AccountStatus)}>
            <option value="PENDING">Pending</option>
            <option value="ACTIVE">Active</option>
            <option value="SUSPENDED">Suspended</option>
            <option value="CLOSED">Closed</option>
          </Select>
          {isSelf && (
            <p className="mt-1 text-xs text-on-surface-variant">
              You can&apos;t change your own status — there&apos;s no way back in once it leaves Active. Ask another admin.
            </p>
          )}
        </div>
        {account.role === "DISTRIBUTOR" && (
          <div>
            <Label>Login email</Label>
            <Input type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
            <p className="mt-1 text-xs text-on-surface-variant">Changing this email signs the distributor out and sends a new welcome link.</p>
          </div>
        )}
        {account.role === "DISTRIBUTOR" && (
          <div>
            <Label>Territory</Label>
            <Input value={territory} onChange={(e) => setTerritory(e.target.value)} />
          </div>
        )}
        {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
        {notice && <p role="status" className="text-sm text-primary">{notice}</p>}
        <Button type="submit" size="sm" disabled={update.isPending}>
          {update.isPending ? "Saving…" : "Save changes"}
        </Button>
      </form>
      {account.role === "DISTRIBUTOR" && account.email && account.status === "ACTIVE" && (
        <Button type="button" variant="secondary" size="sm" onClick={resend} disabled={resendWelcome.isPending || update.isPending || email.trim().toLowerCase() !== account.email}>
          {resendWelcome.isPending ? "Sending…" : "Resend welcome email"}
        </Button>
      )}
    </div>
  );
}
