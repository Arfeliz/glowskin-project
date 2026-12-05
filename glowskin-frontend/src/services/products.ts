import { apiFetch } from "./api";

export const PRODUCT_CURRENCIES = ["USD", "EUR", "DOP"] as const;
export type ProductCurrency = (typeof PRODUCT_CURRENCIES)[number];

export interface Product {
  id: number;
  name: string;
  price: number;
  currency?: ProductCurrency;
  image: string;
  images?: string[];
  alt: string;
  category: string;
  stock?: number;
  // Rich content shown in product detail page (editable from admin)
  description?: string;
  benefitPoints?: string[];
  ingredients?: { name: string; desc: string }[];
  usageSteps?: string[];
}

type ApiProduct = Omit<Product, "currency"> & { currency?: string | null };

export function normalizeProductCurrency(currency?: string | null): ProductCurrency {
  switch (currency?.trim().toUpperCase()) {
    case undefined:
    case "":
    case "USD":
      return "USD";
    case "EUR":
      return "EUR";
    case "DOP":
    case "RD":
      return "DOP";
    default:
      throw new Error(`Divisa no válida recibida desde la API: ${currency}`);
  }
}

function normalizeApiProduct(product: ApiProduct): Product {
  return { ...product, currency: normalizeProductCurrency(product.currency) };
}

export function formatProductPrice(price: number, currency: ProductCurrency = "USD"): string {
  return new Intl.NumberFormat("es-DO", {
    style: "currency",
    currency,
  }).format(price);
}

export function getCurrencyTotals(
  items: readonly { price: number; quantity: number; currency?: ProductCurrency }[],
): { currency: ProductCurrency; total: number }[] {
  const totals = new Map<ProductCurrency, number>();
  for (const item of items) {
    const currency = item.currency ?? "USD";
    totals.set(currency, (totals.get(currency) ?? 0) + item.price * item.quantity);
  }
  return Array.from(totals, ([currency, total]) => ({ currency, total }));
}

export async function getProducts(): Promise<Product[]> {
  const products = await apiFetch<ApiProduct[]>("/products");
  return products.map(normalizeApiProduct);
}

export async function loginAdmin(email: string, password: string): Promise<string> {
  const data = await apiFetch<{ token: string }>("/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  return data.token;
}

export async function createProduct(product: Omit<Product, "id">, token: string): Promise<Product> {
  const created = await apiFetch<ApiProduct>("/products", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify(product),
  });
  return normalizeApiProduct(created);
}

export async function updateProduct(id: number, product: Partial<Product>, token: string): Promise<Product> {
  const updated = await apiFetch<ApiProduct>(`/products/${id}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify(product),
  });
  return normalizeApiProduct(updated);
}

export async function deleteProduct(id: number, token: string): Promise<void> {
  return apiFetch<void>(`/products/${id}`, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${token}` },
  });
}
