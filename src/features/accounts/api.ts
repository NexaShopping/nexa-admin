import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import type { AccountDetail, AccountSummary, CreateDistributorBody, CreateUserBody, DistributorSummary, Role, AccountStatus, UpdateAccountBody } from "@/lib/types";

// Typed wrappers over src/lib/api.ts + the TanStack Query hooks the accounts screens use.

export interface AccountFilters {
  role?: Role;
  status?: AccountStatus;
  q?: string;
}

function accountsQueryString(filters: AccountFilters, cursor?: string) {
  const params = new URLSearchParams();
  if (filters.role) params.set("role", filters.role);
  if (filters.status) params.set("status", filters.status);
  if (filters.q) params.set("q", filters.q);
  if (cursor) params.set("cursor", cursor);
  return params.toString();
}

export function useAccounts(filters: AccountFilters, cursor?: string) {
  const qs = accountsQueryString(filters, cursor);
  return useQuery({
    queryKey: ["accounts", filters, cursor],
    queryFn: () => api.getPage<{ accounts: AccountSummary[] }>(`/accounts${qs ? `?${qs}` : ""}`),
    placeholderData: (prev) => prev,
  });
}

export function useDistributorOptions(q: string, enabled: boolean) {
  return useInfiniteQuery({
    queryKey: ["distributor-options", q],
    initialPageParam: "",
    enabled,
    queryFn: ({ pageParam }) => {
      const params = new URLSearchParams({ role: "DISTRIBUTOR", limit: "20" });
      if (q.trim()) params.set("q", q.trim());
      if (pageParam) params.set("cursor", pageParam);
      return api.getPage<{ accounts: AccountSummary[] }>(`/accounts?${params}`);
    },
    getNextPageParam: (lastPage) => lastPage.meta?.hasMore ? lastPage.meta.cursor : undefined,
  });
}

export function useAccount(id: string | undefined) {
  return useQuery({
    queryKey: ["account", id],
    queryFn: () => api.get<{ account: AccountDetail }>(`/accounts/${id}`),
    enabled: Boolean(id),
  });
}

export function useDistributorSummary(id: string | undefined, enabled: boolean) {
  return useQuery({
    queryKey: ["distributor-summary", id],
    queryFn: () => api.get<{ summary: DistributorSummary }>(`/accounts/${id}/distributor-summary`),
    enabled: Boolean(id) && enabled,
  });
}

export function useCreateDistributor() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: CreateDistributorBody) => api.post<{ account: AccountSummary; welcomeEmailSent?: boolean }>("/accounts/distributors", body),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["accounts"] }),
  });
}

export function useCreateUser() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: CreateUserBody) => api.post<{ account: AccountSummary }>("/accounts/users", body),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["accounts"] });
      qc.invalidateQueries({ queryKey: ["diary", "customer-suggestions"] });
    },
  });
}

export function useUpdateAccount(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: UpdateAccountBody) => api.patch<{ account: AccountSummary; welcomeEmailSent?: boolean }>(`/accounts/${id}`, body),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["accounts"] });
      qc.invalidateQueries({ queryKey: ["account", id] });
    },
  });
}

export function useResendWelcomeEmail(id: string) {
  return useMutation({
    mutationFn: () => api.post<{ ok: true }>(`/accounts/${id}/welcome-email`, {}),
  });
}
