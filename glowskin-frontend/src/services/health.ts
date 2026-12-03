import { apiFetch } from "./api";

export interface AdminHealth {
  status: "ok";
  database: "ok";
}

export function getAdminHealth(token: string): Promise<AdminHealth> {
  return apiFetch<AdminHealth>("/health/dependencies", {
    headers: { Authorization: `Bearer ${token}` },
  });
}
