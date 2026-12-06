"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { useAuth } from "@/lib/auth-context";
import { Spinner } from "@/components/ui";
import "./admin-shell.css";
import "./accounts/accounts-modern.css";
import "./sidebar.css";

const NAV = [
  { href: "/dashboard", label: "Dashboard", icon: HomeIcon },
  { href: "/dashboard/accounts", label: "Accounts", icon: UsersIcon },
  { href: "/dashboard/catalog", label: "Products", icon: BoxIcon },
  { href: "/dashboard/catalog/categories", label: "Categories", icon: TagIcon },
  { href: "/dashboard/inventory", label: "Inventory", icon: StackIcon },
  { href: "/dashboard/orders", label: "Orders", icon: OrdersIcon },
  { href: "/dashboard/accounts?role=DISTRIBUTOR", label: "Credit", icon: CreditIcon },
  { href: "/dashboard/settlements", label: "Settlements", icon: MoneyIcon },
  { href: "/dashboard/diary", label: "Diary", icon: DiaryIcon },
];

const EXTERNAL_DASHBOARDS = [
  { href: "https://business.phonepe.com/dashboard", label: "PhonePe", logo: "/brands/phonepe.png" },
  { href: "https://telemetry.betterstack.com/", label: "Better Stack", logo: "/brands/better-stack.svg" },
] as const;

function getPageHeader(pathname: string) {
  if (pathname === "/dashboard") return { title: "Admin dashboard", description: "Store activity, accounts, orders, and payments at a glance." };
  if (pathname.startsWith("/dashboard/accounts/") && pathname.endsWith("/credit")) return { title: "Distributor credit", description: "Limits, repayments, and credit history." };
  if (pathname.startsWith("/dashboard/accounts/users")) return { title: "Users", description: "Customer accounts and status." };
  if (pathname.startsWith("/dashboard/accounts/distributors")) return { title: "Distributors", description: "Distributor accounts and onboarding." };
  if (pathname.startsWith("/dashboard/accounts")) return { title: "Accounts", description: "Manage people with access to NexaShopping." };
  if (pathname.startsWith("/dashboard/catalog/categories")) return { title: "Categories", description: "Organize the product catalog." };
  if (pathname.startsWith("/dashboard/catalog")) return { title: "Products", description: "Manage catalog items and pricing." };
  if (pathname.startsWith("/dashboard/inventory")) return { title: "Inventory", description: "Review stock across distributors." };
  if (pathname.startsWith("/dashboard/orders")) return { title: "Orders", description: "Track purchases and fulfillment." };
  if (pathname.startsWith("/dashboard/settlements")) return { title: "Settlements", description: "Review distributor payouts." };
  if (pathname.startsWith("/dashboard/diary")) return { title: "Diary", description: "Manage installment collections." };
  if (pathname.startsWith("/dashboard/profile")) return { title: "Profile", description: "Manage your admin account." };
  return { title: "Admin workspace", description: "Manage NexaShopping." };
}

// Credit keeps the original role-filtered accounts route; the Accounts group has dedicated
// Users and Distributors routes. The query param keeps Credit active only on its own view.
function navActive(pathname: string, href: string, currentRole: string | null) {
  const [base, query] = href.split("?");
  if (base === "/dashboard") return pathname === base;
  if (pathname !== base) return false;
  const wantRole = new URLSearchParams(query).get("role");
  return wantRole ? currentRole === wantRole : !currentRole;
}

// useSearchParams() forces whatever calls it to bail out of static prerendering unless it
// sits under its own Suspense boundary — isolated here so only the nav links (not the whole
// dashboard shell) pay that cost.
function NavLinks({ items, pathname, mobile, onNavigate }: Readonly<{
  items: typeof NAV;
  pathname: string;
  mobile: boolean;
  onNavigate?: () => void;
}>) {
  const searchParams = useSearchParams();
  const currentRole = searchParams.get("role");
  return (
    <>
      {items.map((item) => {
        if (item.href === "/dashboard/accounts") return <AccountsNavGroup key={`${item.href}:${pathname}`} pathname={pathname} creditActive={currentRole === "DISTRIBUTOR" && pathname === "/dashboard/accounts"} mobile={mobile} onNavigate={onNavigate} />;
        const active = navActive(pathname, item.href, currentRole);
        const Icon = item.icon;
        return (
          <Link key={item.href} href={item.href} onClick={onNavigate} className={`admin-sidebar__link ${active ? "is-active" : ""}`}>
            <Icon className={mobile ? "h-5 w-5" : "h-4 w-4"} />
            {item.label}
          </Link>
        );
      })}
    </>
  );
}

function AccountsNavGroup({ pathname, creditActive, mobile, onNavigate }: { pathname: string; creditActive: boolean; mobile: boolean; onNavigate?: () => void }) {
  const [open, setOpen] = useState(pathname.startsWith("/dashboard/accounts"));
  const active = pathname.startsWith("/dashboard/accounts") && !creditActive;
  const groupId = mobile ? "admin-accounts-mobile" : "admin-accounts-desktop";

  return (
    <div className="admin-sidebar__group">
      <button type="button" aria-expanded={open} aria-controls={groupId} onClick={() => setOpen((current) => !current)} className={`admin-sidebar__link admin-sidebar__group-trigger ${active ? "is-active" : ""}`}>
        <UsersIcon className={mobile ? "h-5 w-5" : "h-4 w-4"} />
        <span>Accounts</span>
        <ChevronDownIcon className={`admin-sidebar__chevron ${open ? "is-open" : ""}`} />
      </button>
      {open && <div id={groupId} className="admin-sidebar__subnav">
        <Link href="/dashboard/accounts/users" onClick={onNavigate} aria-current={pathname === "/dashboard/accounts/users" ? "page" : undefined} className={`admin-sidebar__sublink ${pathname === "/dashboard/accounts/users" ? "is-active" : ""}`}>Users</Link>
        <Link href="/dashboard/accounts/distributors" onClick={onNavigate} aria-current={pathname === "/dashboard/accounts/distributors" ? "page" : undefined} className={`admin-sidebar__sublink ${pathname === "/dashboard/accounts/distributors" ? "is-active" : ""}`}>Distributors</Link>
      </div>}
    </div>
  );
}

function NavFallback({ items, mobile }: Readonly<{ items: typeof NAV; mobile: boolean }>) {
  return (
    <>
      {items.map((item) => {
        const Icon = item.icon;
        return (
          <span key={item.href} className="admin-sidebar__link">
            <Icon className={mobile ? "h-5 w-5" : "h-4 w-4"} />
            {item.label}
          </span>
        );
      })}
    </>
  );
}

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const { status, account, logout } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const [signingOut, setSigningOut] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    if (status === "anon") router.replace("/login");
  }, [status, router]);

  if (status !== "authed") {
    return (
      <div className="grid flex-1 place-items-center text-ink-soft">
        <Spinner className="h-5 w-5" />
      </div>
    );
  }

  async function handleLogout() {
    setSigningOut(true);
    await logout();
    router.replace("/login");
  }

  const displayName = account?.name?.trim() || account?.email || "Admin";
  const profileInitial = displayName.charAt(0).toUpperCase();
  const navItems = account?.role === "ADMIN" ? NAV : NAV.filter((item) => item.href !== "/dashboard/diary");
  const pageHeader = getPageHeader(pathname);

  return (
    <div className="admin-shell flex h-screen w-full min-w-0 flex-1 overflow-hidden">
      <aside className="admin-sidebar sticky top-0 hidden h-screen w-60 shrink-0 flex-col overflow-hidden sm:flex">
        <div className="admin-sidebar__brand">
          <div className="admin-sidebar__logo"><Image src="/logo.png" alt="" width={26} height={25} /></div>
          <div><span>Nexa<span>Shopping</span></span><small>Admin workspace</small></div>
        </div>
        <nav className="admin-sidebar__nav">
          <Suspense fallback={<NavFallback items={navItems} mobile={false} />}>
            <NavLinks items={navItems} pathname={pathname} mobile={false} />
          </Suspense>
        </nav>
        <div className="admin-sidebar__footer">
          <button type="button" onClick={() => void handleLogout()} disabled={signingOut} className="admin-sidebar__logout"><LogoutIcon className="h-4 w-4" />{signingOut ? "Signing out…" : "Log out"}</button>
        </div>
      </aside>

      <div className="admin-shell__content flex h-screen min-h-0 w-full min-w-0 flex-1 flex-col">
        <header className="admin-shell__header flex min-h-16 items-center justify-between gap-3 border-b border-line bg-surface px-4 py-3 sm:gap-4 sm:px-5 sm:py-0">
          <div className="flex min-w-0 flex-1 items-center gap-2.5">
            <div className="flex shrink-0 items-center gap-2.5 sm:hidden">
              <button type="button" onClick={() => setMobileMenuOpen((open) => !open)} aria-expanded={mobileMenuOpen} aria-controls="admin-mobile-nav" className="grid h-9 w-9 place-items-center rounded-lg border border-line text-ink transition-colors hover:bg-canvas">
                <span className="sr-only">{mobileMenuOpen ? "Close navigation" : "Open navigation"}</span>
                {mobileMenuOpen ? <CloseIcon className="h-5 w-5" /> : <MenuIcon className="h-5 w-5" />}
              </button>
              <Image src="/logo.png" alt="" width={24} height={23} className="h-6 w-auto" />
            </div>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold tracking-tight text-ink sm:text-base">{pageHeader.title}</p>
              <p className="hidden max-w-2xl truncate text-xs text-ink-soft sm:block">{pageHeader.description}</p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2 sm:gap-4"><nav aria-label="External dashboards" className="flex items-center gap-2">
            {EXTERNAL_DASHBOARDS.map((dashboard) => (
              <a
                key={dashboard.href}
                href={dashboard.href}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`Open ${dashboard.label} dashboard in a new tab`}
                className="admin-shell__external-link inline-flex h-9 items-center gap-2 rounded-md border border-line bg-surface px-2.5 text-sm font-medium text-ink transition-colors hover:border-brand/30 hover:bg-brand/5 sm:px-3"
              >
                <Image src={dashboard.logo} alt="" width={20} height={20} className="h-5 w-5 object-contain" />
                <span className="hidden sm:inline">{dashboard.label}</span>
                <span aria-hidden className="hidden text-xs text-ink-soft sm:inline">↗</span>
              </a>
            ))}
          </nav>
          <Link href="/dashboard/profile" aria-label={`Open profile for ${displayName}`} title={displayName} className="grid h-9 w-9 shrink-0 place-items-center overflow-hidden rounded-full border border-line bg-brand/10 text-sm font-semibold text-brand transition hover:ring-2 hover:ring-brand/20">
            {account?.avatarUrl ? <Image src={account.avatarUrl} alt="" width={36} height={36} unoptimized className="h-full w-full object-cover" /> : profileInitial}
          </Link></div>
        </header>
        <>
          <button type="button" aria-label="Close navigation" onClick={() => setMobileMenuOpen(false)} className={`fixed inset-0 z-40 bg-black/25 transition-opacity sm:hidden ${mobileMenuOpen ? "opacity-100" : "pointer-events-none opacity-0"}`} />
          <div id="admin-mobile-nav" className={`admin-mobile-drawer fixed inset-y-0 left-0 z-50 flex h-screen w-[min(82vw,320px)] flex-col overflow-hidden px-4 py-5 shadow-2xl transition-transform duration-300 ease-out sm:hidden ${mobileMenuOpen ? "translate-x-0" : "-translate-x-full"}`}>
            <div className="admin-mobile-drawer__head"><div><strong>Nexa<span>Shopping</span></strong><small>Admin workspace</small></div><button type="button" onClick={() => setMobileMenuOpen(false)} aria-label="Close navigation"><CloseIcon className="h-5 w-5" /></button></div>
            <nav className="admin-sidebar__nav admin-sidebar__nav--mobile">
              <Suspense fallback={<NavFallback items={navItems} mobile />}>
                <NavLinks items={navItems} pathname={pathname} mobile onNavigate={() => setMobileMenuOpen(false)} />
              </Suspense>
            </nav>
            <div className="admin-sidebar__footer admin-sidebar__footer--mobile">
              <button type="button" onClick={() => { setMobileMenuOpen(false); void handleLogout(); }} disabled={signingOut} className="admin-sidebar__logout"><LogoutIcon className="h-4 w-4" />{signingOut ? "Signing out…" : "Log out"}</button>
            </div>
          </div>
        </>
        <main className="admin-shell__main flex-1 overflow-y-auto p-6">{children}</main>
      </div>
    </div>
  );
}

function CloseIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className={className}>
      <path d="m6 6 12 12M18 6 6 18" strokeLinecap="round" />
    </svg>
  );
}

function LogoutIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className={className} aria-hidden="true">
      <path d="M10 4H6.5A2.5 2.5 0 0 0 4 6.5v11A2.5 2.5 0 0 0 6.5 20H10" strokeLinecap="round" />
      <path d="M13 7.5 18 12l-5 4.5M18 12H8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function ChevronDownIcon({ className }: { className?: string }) {
  return <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.7" className={className} aria-hidden="true"><path d="m5 7.5 5 5 5-5" strokeLinecap="round" strokeLinejoin="round" /></svg>;
}

function MenuIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className={className}>
      <path d="M4 6h16M4 12h16M4 18h16" strokeLinecap="round" />
    </svg>
  );
}

function HomeIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className={className}>
      <path d="M4 11.5 12 4l8 7.5M6 10v9h12v-9" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function BoxIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className={className}>
      <path
        d="M3.5 7.5 12 3l8.5 4.5v9L12 21l-8.5-4.5v-9Z M3.5 7.5 12 12l8.5-4.5M12 12v9"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function StackIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className={className}>
      <path
        d="M12 3.5 3.5 8 12 12.5 20.5 8 12 3.5Z M3.5 12 12 16.5 20.5 12 M3.5 16 12 20.5 20.5 16"
        strokeLinejoin="round"
        strokeLinecap="round"
      />
    </svg>
  );
}

function OrdersIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className={className}>
      <path
        d="M6 3.5h9l3.5 3.5V19a1.5 1.5 0 0 1-1.5 1.5H6A1.5 1.5 0 0 1 4.5 19V5A1.5 1.5 0 0 1 6 3.5Z"
        strokeLinejoin="round"
      />
      <path d="M15 3.5V7h3.5M8 11.5h8M8 15h5" strokeLinecap="round" />
    </svg>
  );
}

function UsersIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className={className}>
      <circle cx="9" cy="8" r="3.2" />
      <path d="M3.5 20c0-3.3 2.5-5.8 5.5-5.8s5.5 2.5 5.5 5.8" strokeLinecap="round" />
      <path d="M16 8.2a3 3 0 1 1 3.3 3M20.5 20c0-2.9-2-5.2-4.5-5.7" strokeLinecap="round" />
    </svg>
  );
}

function TagIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className={className}>
      <path
        d="M12.6 3.5H5a1.5 1.5 0 0 0-1.5 1.5v7.6c0 .4.16.78.44 1.06l9.4 9.4c.58.58 1.53.58 2.12 0l7.1-7.1c.58-.58.58-1.53 0-2.12l-9.4-9.4a1.5 1.5 0 0 0-1.06-.44Z"
        strokeLinejoin="round"
      />
      <circle cx="8.25" cy="8.25" r="1.25" />
    </svg>
  );
}

function MoneyIcon({ className }: { className?: string }) {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className={className}><rect x="3.5" y="5" width="17" height="14" rx="2" /><path d="M3.5 9h17M8 14h3" strokeLinecap="round" /></svg>;
}

function CreditIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className={className}>
      <rect x="3.5" y="5.5" width="17" height="13" rx="2" />
      <path d="M3.5 9.5h17" strokeLinecap="round" />
      <path d="M6.5 14.5h4" strokeLinecap="round" />
    </svg>
  );
}

function DiaryIcon({ className }: { className?: string }) {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className={className}><rect x="5" y="3.5" width="15" height="17" rx="2" /><path d="M9 3.5v17M12 9h5M12 13h5M12 17h3" strokeLinecap="round" /></svg>;
}
