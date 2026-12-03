import { apiFetch } from "./api";

export interface ProductImage {
  path: string;
  url: string;
  createdAt?: string;
}

async function imageRequest<T>(path: string, token: string, options?: RequestInit): Promise<T> {
  const headers = new Headers(options?.headers);
  headers.set("Authorization", `Bearer ${token}`);
  return apiFetch<T>(`/images${path}`, { ...options, headers });
}

export function getProductImages(token: string): Promise<ProductImage[]> {
  return imageRequest<ProductImage[]>("/", token);
}

export function uploadProductImage(file: File, token: string): Promise<ProductImage> {
  const body = new FormData();
  body.append("image", file);
  return imageRequest<ProductImage>("/", token, { method: "POST", body });
}

export function deleteProductImage(path: string, token: string): Promise<void> {
  return imageRequest<void>("/", token, {
    method: "DELETE",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ path }),
  });
}