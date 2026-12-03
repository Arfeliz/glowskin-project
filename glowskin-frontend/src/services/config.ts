import { apiFetch } from "./api";

export interface AppConfig {
  wa_phone: string;
  instagram_url: string;
  tiktok_url: string;
  promo_badge?: string;
  promo_title?: string;
  promo_subtitle?: string;
  banner_image_url?: string;
  promo_cta?: string;
}

export async function getConfig(): Promise<AppConfig> {
  return apiFetch<AppConfig>("/config");
}

export async function updateConfig(config: Partial<AppConfig>, token: string): Promise<AppConfig> {
  return apiFetch<AppConfig>("/config", {
    method: "PUT",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify(config),
  });
}
