"use client";

import { useEffect, useRef, useState } from "react";
import { useDistributorOptions } from "./api";

type DistributorOption = { id: string; name: string };

export function ReferringDistributorSelect({
  value,
  onChange,
}: {
  value: DistributorOption | null;
  onChange: (option: DistributorOption | null) => void;
}) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const rootRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const results = useDistributorOptions(search, open);
  const options = results.data?.pages.flatMap((page) => page.data.accounts) ?? [];

  useEffect(() => {
    if (!open) return;
    searchRef.current?.focus();
    function closeOnOutsideClick(event: PointerEvent) {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    }
    document.addEventListener("pointerdown", closeOnOutsideClick);
    return () => document.removeEventListener("pointerdown", closeOnOutsideClick);
  }, [open]);

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        aria-label="Referred by distributor"
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => { setSearch(""); setOpen((current) => !current); }}
        className="flex min-h-11 w-full items-center justify-between gap-3 rounded-lg border border-outline-variant bg-surface-container-lowest px-3 py-2 text-left text-sm text-on-surface focus-visible:outline-2 focus-visible:outline-primary"
      >
        <span className={value ? "truncate" : "truncate text-on-surface-variant"}>{value?.name ?? "Select distributor (optional)"}</span>
        <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" className="h-4 w-4 shrink-0 text-on-surface-variant"><path d="m5 7.5 5 5 5-5" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" /></svg>
      </button>

      {open && (
        <div className="mt-1 overflow-hidden rounded-lg border border-outline-variant bg-surface-container-lowest shadow-lg">
          <div className="border-b border-outline-variant p-2">
            <input
              ref={searchRef}
              type="search"
              aria-label="Search distributors by name"
              placeholder="Search by name"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              onKeyDown={(event) => { if (event.key === "Enter") event.preventDefault(); if (event.key === "Escape") { event.stopPropagation(); setOpen(false); } }}
              className="w-full rounded-md border border-outline-variant bg-surface px-3 py-2 text-sm text-on-surface outline-none focus:border-primary"
            />
          </div>
          {value && <button type="button" onClick={() => { onChange(null); setOpen(false); }} className="w-full border-b border-outline-variant px-3 py-2 text-left text-xs text-primary hover:bg-surface-container-high">Clear selection</button>}
          <div
            role="listbox"
            aria-label="Distributor names"
            className="max-h-[200px] overflow-y-auto overscroll-contain"
            onScroll={(event) => {
              const list = event.currentTarget;
              if (list.scrollHeight - list.scrollTop - list.clientHeight < 80 && results.hasNextPage && !results.isFetchingNextPage) void results.fetchNextPage();
            }}
          >
            {options.map((account) => (
              <button
                key={account.id}
                type="button"
                role="option"
                aria-selected={account.id === value?.id}
                onClick={() => { onChange({ id: account.id, name: account.name ?? "Unnamed distributor" }); setOpen(false); }}
                className="flex h-10 w-full items-center px-3 text-left text-sm text-on-surface hover:bg-surface-container-high focus:bg-surface-container-high focus:outline-none"
              >
                <span className="truncate">{account.name ?? "Unnamed distributor"}</span>
              </button>
            ))}
            {results.isPending && <p className="px-3 py-3 text-sm text-on-surface-variant">Loading distributors…</p>}
            {results.isError && <p className="px-3 py-3 text-sm text-red-700">Could not load distributors. Close and reopen to retry.</p>}
            {!results.isPending && !results.isError && options.length === 0 && <p className="px-3 py-3 text-sm text-on-surface-variant">No distributors found.</p>}
            {results.isFetchingNextPage && <p className="px-3 py-2 text-xs text-on-surface-variant">Loading more…</p>}
          </div>
        </div>
      )}
    </div>
  );
}
