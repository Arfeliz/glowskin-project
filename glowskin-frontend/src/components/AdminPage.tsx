import { useCallback, useEffect, useState } from "react";
import { formatProductPrice, type Product } from "../services/products";
import {
  loginAdmin,
  createProduct as apiCreateProduct,
  updateProduct as apiUpdateProduct,
  deleteProduct as apiDeleteProduct,
} from "../services/products";
import { ApiError } from "../services/api";
import { updateConfig } from "../services/config";
import { getAdminHealth } from "../services/health";
import { useConfig } from "../context/ConfigContext";
import AdminProductEditPage, { type AdminProduct } from "./AdminProductEditPage";

const STOCK_DEFAULTS = [24, 3, 12, 1, 8, 15, 9, 22];
const CATEGORIES = ["Skincare", "Cuidado Corporal", "Aromas y Velas", "Suplementos", "Cuidado Masculino"];

type AdminTab = "overview" | "inventory" | "config";
type AdminHealthStatus = "checking" | "online" | "offline";

interface AdminPageProps {
  products: Product[];
  onUpdateProducts: (products: Product[]) => void;
  onGoToStore: () => void;
}

// ── Shared sub-components ────────────────────────────────────────────────────

function FieldLabel({ htmlFor, children }: { htmlFor: string; children: React.ReactNode }) {
  return (
    <label htmlFor={htmlFor} className="text-[10px] font-bold text-primary uppercase tracking-wide ml-1">
      {children}
    </label>
  );
}

function isValidHttpsUrl(value: string, allowedHosts?: string[]): boolean {
  if (!value.trim()) return true;

  try {
    const url = new URL(value.trim());
    return url.protocol === "https:" && (!allowedHosts || allowedHosts.some(
      (host) => url.hostname === host || url.hostname.endsWith(`.${host}`)
    ));
  } catch {
    return false;
  }
}

// ── Main component ───────────────────────────────────────────────────────────

export default function AdminPage({ products, onUpdateProducts, onGoToStore }: AdminPageProps) {
  // Auth
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [token, setToken] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [authError, setAuthError] = useState("");
  const [authLoading, setAuthLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  // Navigation
  const [activeTab, setActiveTab] = useState<AdminTab>("overview");

  // Editable inventory
  const [adminProducts, setAdminProducts] = useState<AdminProduct[]>(() =>
    products.map((p, i) => ({ ...p, stock: p.stock ?? STOCK_DEFAULTS[i] ?? 10 }))
  );
  const [inventorySearch, setInventorySearch] = useState("");
  const [inventoryCategory, setInventoryCategory] = useState("");
  const [isNewProduct, setIsNewProduct] = useState(false);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [isDeletingProduct, setIsDeletingProduct] = useState(false);
  const [productDeleteError, setProductDeleteError] = useState("");
  const [productSaveError, setProductSaveError] = useState("");
  const [isSavingProduct, setIsSavingProduct] = useState(false);
  const [fullEditProduct, setFullEditProduct] = useState<AdminProduct | null>(null);
  const [adminHealthStatus, setAdminHealthStatus] = useState<AdminHealthStatus>("checking");

  // Sync adminProducts when parent reloads from API (render-time update, no effect needed)
  const [prevProducts, setPrevProducts] = useState(products);
  if (prevProducts !== products) {
    setPrevProducts(products);
    setAdminProducts(products.map((p, i) => ({ ...p, stock: p.stock ?? STOCK_DEFAULTS[i] ?? 10 })));
  }

  const {
    waPhone: configWaPhone,
    setWaPhone: setConfigPhone,
    instagramUrl: configInstagramUrl,
    tiktokUrl: configTiktokUrl,
    setSocialLinks,
    promoBadge: configPromoBadge,
    promoTitle: configPromoTitle,
    promoSubtitle: configPromoSubtitle,
    bannerImageUrl: configBannerImageUrl,
    promoCta: configPromoCta,
    setMarketingConfig,
  } = useConfig();

  // Config
  const [waPhone, setWaPhone] = useState("");
  const [prevConfigPhone, setPrevConfigPhone] = useState("");
  if (prevConfigPhone !== configWaPhone) {
    setPrevConfigPhone(configWaPhone);
    setWaPhone(configWaPhone);
  }
  const [waSaved, setWaSaved] = useState(false);
  const [igLink, setIgLink] = useState(configInstagramUrl);
  const [ttLink, setTtLink] = useState(configTiktokUrl);
  const [prevConfigSocial, setPrevConfigSocial] = useState({ instagramUrl: configInstagramUrl, tiktokUrl: configTiktokUrl });
  if (prevConfigSocial.instagramUrl !== configInstagramUrl || prevConfigSocial.tiktokUrl !== configTiktokUrl) {
    setPrevConfigSocial({ instagramUrl: configInstagramUrl, tiktokUrl: configTiktokUrl });
    setIgLink(configInstagramUrl);
    setTtLink(configTiktokUrl);
  }
  const [socialSaved, setSocialSaved] = useState(false);
  const [promoBadge, setPromoBadge] = useState(configPromoBadge);
  const [promoTitle, setPromoTitle] = useState(configPromoTitle);
  const [promoSubtitle, setPromoSubtitle] = useState(configPromoSubtitle);
  const [bannerImageUrl, setBannerImageUrl] = useState(configBannerImageUrl);
  const [promoCta, setPromoCta] = useState(configPromoCta);
  const [prevMarketing, setPrevMarketing] = useState({
    promoBadge: configPromoBadge,
    promoTitle: configPromoTitle,
    promoSubtitle: configPromoSubtitle,
    bannerImageUrl: configBannerImageUrl,
    promoCta: configPromoCta,
  });
  const [marketingSaved, setMarketingSaved] = useState(false);
  const [waConfigError, setWaConfigError] = useState("");
  const [socialConfigError, setSocialConfigError] = useState("");
  const [marketingConfigError, setMarketingConfigError] = useState("");
  const [waSaving, setWaSaving] = useState(false);
  const [socialSaving, setSocialSaving] = useState(false);
  const [marketingSaving, setMarketingSaving] = useState(false);

  if (
    prevMarketing.promoBadge !== configPromoBadge ||
    prevMarketing.promoTitle !== configPromoTitle ||
    prevMarketing.promoSubtitle !== configPromoSubtitle ||
    prevMarketing.bannerImageUrl !== configBannerImageUrl ||
    prevMarketing.promoCta !== configPromoCta
  ) {
    setPrevMarketing({
      promoBadge: configPromoBadge,
      promoTitle: configPromoTitle,
      promoSubtitle: configPromoSubtitle,
      bannerImageUrl: configBannerImageUrl,
      promoCta: configPromoCta,
    });
    setPromoBadge(configPromoBadge);
    setPromoTitle(configPromoTitle);
    setPromoSubtitle(configPromoSubtitle);
    setBannerImageUrl(configBannerImageUrl);
    setPromoCta(configPromoCta);
  }

  const handleSessionExpired = useCallback(() => {
    setIsLoggedIn(false);
    setToken("");
    setPassword("");
    setAdminHealthStatus("checking");
    setAuthError("Tu sesión expiró. Inicia sesión nuevamente.");
    setFullEditProduct(null);
    setDeletingId(null);
  }, []);

  useEffect(() => {
    if (!isLoggedIn || !token) return;

    let active = true;
    const checkHealth = async () => {
      try {
        await getAdminHealth(token);
        if (active) setAdminHealthStatus("online");
      } catch (error: unknown) {
        if (!active) return;
        if (error instanceof ApiError && error.status === 401) {
          handleSessionExpired();
          return;
        }
        setAdminHealthStatus("offline");
      }
    };

    void checkHealth();
    const intervalId = window.setInterval(() => void checkHealth(), 60_000);
    return () => {
      active = false;
      window.clearInterval(intervalId);
    };
  }, [handleSessionExpired, isLoggedIn, token]);

  // Auth
  const handleLogin = () => {
    if (authLoading) return;
    setAuthLoading(true);
    setAuthError("");
    loginAdmin(email.trim(), password)
      .then((t) => {
        setToken(t);
        setAdminHealthStatus("checking");
        setIsLoggedIn(true);
      })
      .catch((error: unknown) => {
        if (error instanceof ApiError && error.status === 401) {
          setAuthError("Usuario o contraseña incorrectos.");
        } else if (error instanceof ApiError && error.status === 429) {
          setAuthError("Demasiados intentos. Espera 15 minutos e inténtalo de nuevo.");
        } else {
          setAuthError("No se pudo conectar. Inténtalo nuevamente.");
        }
      })
      .finally(() => setAuthLoading(false));
  };
  const handleLogout = () => {
    setIsLoggedIn(false);
    setToken("");
    setEmail("");
    setPassword("");
    setAuthError("");
    setDeletingId(null);
    setAdminHealthStatus("checking");
  };

  // Inventory
  const openEdit = (p: AdminProduct) => { setProductSaveError(""); setFullEditProduct(p); setIsNewProduct(false); };
  const openAdd = () => {
    setProductSaveError("");
    setFullEditProduct({ id: 0, name: "", price: 0, category: CATEGORIES[0], image: "", alt: "", stock: 0 });
    setIsNewProduct(true);
  };
  const handleSaveProduct = (p: AdminProduct) => {
    setProductSaveError("");
    setIsSavingProduct(true);
    const apiCall = isNewProduct
      ? apiCreateProduct({ name: p.name, price: p.price, currency: p.currency, image: p.image, images: p.images, alt: p.alt, category: p.category, stock: p.stock, description: p.description, benefitPoints: p.benefitPoints, ingredients: p.ingredients, usageSteps: p.usageSteps }, token)
      : apiUpdateProduct(p.id, p, token);
    apiCall
      .then((saved) => {
        const asAdmin: AdminProduct = { ...saved, stock: p.stock };
        setAdminProducts((prev) =>
          isNewProduct ? [...prev, asAdmin] : prev.map((x) => (x.id === p.id ? asAdmin : x))
        );
        onUpdateProducts([]);
        setFullEditProduct(null);
        setActiveTab("inventory");
      })
      .catch((error: unknown) => {
        console.error("Error al guardar el producto:", error);
        if (error instanceof ApiError && error.status === 401) {
          handleSessionExpired();
          return;
        }
        setProductSaveError("No se pudo realizar la operación.");
      })
      .finally(() => setIsSavingProduct(false));
  };
  const handleDelete = async (id: number) => {
    if (deletingId !== id) {
      setDeletingId(id);
      setProductDeleteError("");
      return;
    }

    if (isDeletingProduct) return;
    setIsDeletingProduct(true);
    setProductDeleteError("");
    try {
      await apiDeleteProduct(id, token);
      setAdminProducts((prev) => prev.filter((p) => p.id !== id));
      onUpdateProducts([]);
      setDeletingId(null);
    } catch (error: unknown) {
      console.error("Error al eliminar el producto:", error);
      if (error instanceof ApiError && error.status === 401) {
        handleSessionExpired();
        return;
      }
      setProductDeleteError("No se pudo eliminar el producto. Inténtalo de nuevo.");
    } finally {
      setIsDeletingProduct(false);
    }
  };

  const TABS: { id: AdminTab; icon: string; label: string }[] = [
    { id: "overview",   icon: "dashboard",    label: "Resumen"    },
    { id: "inventory",  icon: "inventory_2",  label: "Inventario" },
    { id: "config",     icon: "settings",     label: "Config"     },
  ];

  const lowStock = adminProducts.filter((p) => p.stock <= 3);
  const totalStock = adminProducts.reduce((sum, product) => sum + (product.stock ?? 0), 0);
  const activeCategories = CATEGORIES.filter((category) => adminProducts.some((product) => product.category === category)).length;
  const inventoryCategories = [...new Set(adminProducts.map((product) => product.category))]
    .sort((a, b) => a.localeCompare(b, "es"));
  const normalizedInventorySearch = inventorySearch.trim().toLocaleLowerCase();
  const filteredProducts = adminProducts.filter((product) =>
    (!inventoryCategory || product.category === inventoryCategory)
    && (!normalizedInventorySearch || product.name.toLocaleLowerCase().includes(normalizedInventorySearch))
  );

  return (
    <div className="min-h-screen bg-background">
      {/* ── Login gate ── */}
      {!isLoggedIn && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="admin-login-title"
          className="fixed inset-0 z-[60] flex items-center justify-center bg-background/80 backdrop-blur-md px-margin-mobile"
        >
          <div
            className="relative w-full max-w-sm bg-surface-container-lowest p-8 rounded-2xl border border-outline-variant/30 space-y-6"
            style={{ boxShadow: "0px 10px 30px rgba(220, 174, 150, 0.18)" }}
          >
            {/* Botón volver — esquina superior derecha */}
            <button
              type="button"
              onClick={onGoToStore}
              className="absolute top-4 right-4 w-8 h-8 flex items-center justify-center rounded-full text-on-surface-variant hover:text-on-surface hover:bg-surface-container active:scale-90 transition-all"
              aria-label="Volver a la tienda"
            >
              <span className="material-symbols-outlined text-[20px]">close</span>
            </button>
            <div className="text-center space-y-2">
              <span className="material-symbols-outlined text-primary text-4xl block">lock</span>
              <h2 id="admin-login-title" className="font-headline-sm text-headline-sm text-on-surface">Acceso Restringido</h2>
              <p className="text-sm text-on-surface-variant">Inicie sesión para gestionar su tienda.</p>
            </div>
            <form
              className="space-y-4"
              onSubmit={(event) => {
                event.preventDefault();
                handleLogin();
              }}
            >
              <div className="space-y-1">
                <FieldLabel htmlFor="admin-email">Usuario</FieldLabel>
                <input
                  id="admin-email"
                  name="email"
                  type="email"
                  value={email}
                  autoComplete="username"
                  required
                  onChange={(e) => { setEmail(e.target.value); setAuthError(""); }}
                  placeholder="admin@glowskin.com"
                  className="w-full px-4 py-3 rounded-lg border border-outline-variant focus:border-primary text-sm bg-white outline-none transition-colors"
                />
              </div>
              <div className="space-y-1">
                <FieldLabel htmlFor="admin-password">Contraseña</FieldLabel>
                <div className="relative">
                  <input
                    id="admin-password"
                    name="password"
                    type={showPassword ? "text" : "password"}
                    value={password}
                    autoComplete="current-password"
                    required
                    onChange={(e) => { setPassword(e.target.value); setAuthError(""); }}
                    placeholder="••••••••"
                    className="w-full pl-4 pr-12 py-3 rounded-lg border border-outline-variant focus:border-primary text-sm bg-white outline-none transition-colors"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-on-surface-variant hover:text-primary active:scale-90 transition-all"
                    aria-label={showPassword ? "Ocultar contraseña" : "Mostrar contraseña"}
                  >
                    <span className="material-symbols-outlined text-[20px]">
                      {showPassword ? "visibility_off" : "visibility"}
                    </span>
                  </button>
                </div>
              </div>
              {authError && <p role="alert" className="text-xs text-error font-semibold pl-1">{authError}</p>}
              <button
                type="submit"
                disabled={authLoading}
                className="w-full bg-primary text-on-primary py-4 rounded-full font-label-md text-label-md shadow-lg active:scale-95 transition-all disabled:opacity-60"
              >
                {authLoading ? "Verificando..." : "Entrar al Panel"}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* ── Header ── */}
      <header className="fixed top-0 w-full z-50 bg-surface/95 backdrop-blur-md flex justify-between items-center px-margin-mobile h-14 sm:h-16 border-b border-outline-variant/30 shadow-[0_1px_0_rgba(18,18,18,0.04)]">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-full bg-primary/10 text-primary">
            <span className="material-symbols-outlined text-[20px]" style={{ fontVariationSettings: "'FILL' 1" }}>
              admin_panel_settings
            </span>
          </div>
          <div>
            <div className="text-[10px] uppercase tracking-[0.2em] text-on-surface-variant">GlowSkin</div>
            <h1 className="font-headline-md text-headline-sm text-primary tracking-tight select-none">Admin</h1>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <button onClick={onGoToStore} className="flex items-center gap-1 rounded-full border border-outline-variant/40 px-3 py-1.5 text-on-surface-variant hover:text-primary hover:border-primary/40 active:scale-90 transition-all">
            <span className="material-symbols-outlined text-[18px]">storefront</span>
            <span className="text-label-sm font-label-sm hidden sm:inline">Tienda</span>
          </button>
          {isLoggedIn && (
            <button onClick={handleLogout} className="flex items-center gap-1 rounded-full border border-error/20 px-3 py-1.5 text-on-surface-variant hover:text-error hover:border-error/30 active:scale-90 transition-all">
              <span className="material-symbols-outlined text-[18px]">logout</span>
              <span className="text-label-sm font-label-sm hidden sm:inline">Salir</span>
            </button>
          )}
        </div>
      </header>

      {/* ── Tab bar (only when logged in) ── */}
      {isLoggedIn && (
        <div
          role="tablist"
          aria-label="Secciones de administración"
          className="fixed top-14 sm:top-16 w-full z-40 bg-surface border-b border-outline-variant/30 flex"
        >
          {TABS.map((tab) => (
            <button
              key={tab.id}
              id={`admin-tab-${tab.id}`}
              type="button"
              role="tab"
              aria-selected={activeTab === tab.id}
              aria-controls={`admin-panel-${tab.id}`}
              tabIndex={activeTab === tab.id ? 0 : -1}
              onClick={() => setActiveTab(tab.id)}
              onKeyDown={(event) => {
                const currentIndex = TABS.findIndex((item) => item.id === tab.id);
                let nextIndex: number | null = null;
                if (event.key === "ArrowRight") nextIndex = (currentIndex + 1) % TABS.length;
                if (event.key === "ArrowLeft") nextIndex = (currentIndex - 1 + TABS.length) % TABS.length;
                if (event.key === "Home") nextIndex = 0;
                if (event.key === "End") nextIndex = TABS.length - 1;
                if (nextIndex !== null) {
                  event.preventDefault();
                  const nextTab = TABS[nextIndex];
                  if (nextTab) {
                    setActiveTab(nextTab.id);
                    document.getElementById(`admin-tab-${nextTab.id}`)?.focus();
                  }
                }
              }}
              className={`flex-1 flex flex-col items-center justify-center py-2 gap-0.5 transition-colors ${
                activeTab === tab.id
                  ? "text-primary border-b-2 border-primary"
                  : "text-on-surface-variant hover:text-on-surface border-b-2 border-transparent"
              }`}
            >
              <span
                className="material-symbols-outlined text-[20px]"
                style={activeTab === tab.id ? { fontVariationSettings: "'FILL' 1" } : undefined}
              >
                {tab.icon}
              </span>
              <span className="text-[10px] font-semibold tracking-wide">{tab.label}</span>
            </button>
          ))}
        </div>
      )}

      {/* ── Main content ── */}
      <main
        aria-hidden={!isLoggedIn}
        inert={!isLoggedIn}
        className={`px-margin-mobile max-w-lg mx-auto pb-32 ${
          isLoggedIn ? "pt-28 sm:pt-32" : "pt-20 sm:pt-24 blur-sm pointer-events-none select-none"
        }`}
      >

        {/* ═══ OVERVIEW ═══ */}
        <div
          id="admin-panel-overview"
          role="tabpanel"
          aria-labelledby="admin-tab-overview"
          tabIndex={0}
          hidden={isLoggedIn && activeTab !== "overview"}
          className="space-y-stack-lg"
        >
            <section className="rounded-2xl border border-outline-variant/30 bg-surface-container-lowest p-5 shadow-[0_8px_24px_rgba(19,17,16,0.04)]">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-[10px] uppercase tracking-[0.22em] text-on-surface-variant">Dashboard</p>
                  <h2 className="mt-1 font-headline-sm text-headline-sm text-on-surface">Gestión de tienda</h2>
                </div>
                <span
                  role="status"
                  aria-live="polite"
                  className={`rounded-full px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.18em] ${
                    adminHealthStatus === "online"
                      ? "bg-primary/10 text-primary"
                      : adminHealthStatus === "offline"
                        ? "bg-error-container text-error"
                        : "bg-surface-container text-on-surface-variant"
                  }`}
                >
                  {adminHealthStatus === "online"
                    ? "Online"
                    : adminHealthStatus === "offline"
                      ? "Sin conexión"
                      : "Comprobando"}
                </span>
              </div>
              <p className="mt-3 font-body-md text-on-surface-variant">Control del catálogo, stock y contacto de la marca.</p>
            </section>

            {/* Stats */}
            <section className="grid grid-cols-2 gap-4">
              <div className="rounded-2xl border border-outline-variant/20 bg-surface-container-lowest p-4 shadow-[0_8px_22px_rgba(19,17,16,0.03)]">
                <div className="text-label-sm font-label-sm text-on-surface-variant mb-1">Productos</div>
                <div className="text-headline-sm font-headline-sm text-primary">{adminProducts.length}</div>
              </div>
              <div className="rounded-2xl border border-outline-variant/20 bg-surface-container-lowest p-4 shadow-[0_8px_22px_rgba(19,17,16,0.03)]">
                <div className="text-label-sm font-label-sm text-on-surface-variant mb-1">Stock total</div>
                <div className="text-headline-sm font-headline-sm text-primary">{totalStock}</div>
              </div>
              <div className="rounded-2xl border border-outline-variant/20 bg-surface-container-lowest p-4 shadow-[0_8px_22px_rgba(19,17,16,0.03)]">
                <div className="text-label-sm font-label-sm text-on-surface-variant mb-1">Categorías</div>
                <div className="text-headline-sm font-headline-sm text-primary">{activeCategories}</div>
              </div>
              <div className="rounded-2xl border border-outline-variant/20 bg-surface-container-lowest p-4 shadow-[0_8px_22px_rgba(19,17,16,0.03)]">
                <div className="text-label-sm font-label-sm text-on-surface-variant mb-1">Stock crítico</div>
                <div className="text-headline-sm font-headline-sm text-primary">{lowStock.length}</div>
              </div>
            </section>

            {/* Low stock alert */}
            {lowStock.length > 0 && (
              <section className="bg-error-container/30 border border-error/20 p-4 rounded-xl space-y-2">
                <div className="flex items-center gap-2">
                  <span className="material-symbols-outlined text-error text-[18px]">warning</span>
                  <span className="font-label-md text-label-md text-error uppercase tracking-widest">Stock Crítico</span>
                </div>
                {lowStock.map((p) => (
                  <div key={p.id} className="flex items-center justify-between text-sm">
                    <span className="font-semibold text-on-surface line-clamp-1">{p.name}</span>
                    <span className="text-error font-bold ml-2 flex-shrink-0">
                      {p.stock === 0 ? "Agotado" : `${p.stock} restantes`}
                    </span>
                  </div>
                ))}
                <button onClick={() => setActiveTab("inventory")} className="text-xs text-primary font-semibold underline">
                  Ir al inventario →
                </button>
              </section>
            )}

            {/* Quick actions */}
            <section className="space-y-stack-sm">
              <div className="flex justify-between items-center">
                <h3 className="font-label-md text-label-md text-on-surface uppercase tracking-widest">Acciones rápidas</h3>
              </div>
              <div className="grid grid-cols-1 gap-3">
                <button
                  onClick={() => setActiveTab("inventory")}
                  className="flex items-center justify-between rounded-2xl border border-outline-variant/30 bg-surface-container-lowest p-4 text-left shadow-[0_8px_16px_rgba(19,17,16,0.02)] hover:border-primary/40 hover:bg-surface-container transition-colors"
                >
                  <div>
                    <div className="font-semibold text-on-surface">Gestionar catálogo</div>
                    <div className="text-xs text-on-surface-variant">Agregar, editar o borrar productos</div>
                  </div>
                  <span className="material-symbols-outlined text-primary">arrow_forward</span>
                </button>
                <button
                  onClick={() => setActiveTab("config")}
                  className="flex items-center justify-between rounded-2xl border border-outline-variant/30 bg-surface-container-lowest p-4 text-left shadow-[0_8px_16px_rgba(19,17,16,0.02)] hover:border-primary/40 hover:bg-surface-container transition-colors"
                >
                  <div>
                    <div className="font-semibold text-on-surface">Configurar contacto</div>
                    <div className="text-xs text-on-surface-variant">WhatsApp y redes sociales</div>
                  </div>
                  <span className="material-symbols-outlined text-primary">arrow_forward</span>
                </button>
              </div>
            </section>
        </div>

        {/* ═══ INVENTORY ═══ */}
        <div
          id="admin-panel-inventory"
          role="tabpanel"
          aria-labelledby="admin-tab-inventory"
          tabIndex={0}
          hidden={!isLoggedIn || activeTab !== "inventory"}
          className="space-y-stack-md"
        >
            <div className="flex justify-between items-center">
              <h2 className="font-headline-sm text-headline-sm text-on-surface">Inventario</h2>
              <button
                onClick={openAdd}
                className="flex items-center gap-1 bg-primary text-on-primary rounded-full px-4 py-2 font-label-md text-label-md active:scale-95 transition-all shadow-md"
              >
                <span className="material-symbols-outlined text-[18px]">add</span>
                <span>Nuevo</span>
              </button>
            </div>

            <label className="relative block">
              <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant text-[20px]">
                search
              </span>
              <input
                type="search"
                value={inventorySearch}
                onChange={(event) => setInventorySearch(event.target.value)}
                placeholder="Buscar artículo por nombre"
                aria-label="Buscar artículo por nombre"
                className="w-full rounded-xl border border-outline-variant/40 bg-surface-container-lowest py-3 pl-10 pr-4 text-sm text-on-surface outline-none transition-colors focus:border-primary"
              />
            </label>

            {/* Category filters */}
            <div className="flex gap-2 flex-wrap">
              <button
                type="button"
                onClick={() => setInventoryCategory("")}
                aria-pressed={!inventoryCategory}
                className={`text-[11px] px-3 py-1 rounded-full font-medium transition-colors ${
                  !inventoryCategory
                    ? "bg-primary text-on-primary"
                    : "bg-secondary-container text-on-secondary-container"
                }`}
              >
                Todas ({adminProducts.length})
              </button>
              {inventoryCategories.map((cat) => {
                const count = adminProducts.filter((p) => p.category === cat).length;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setInventoryCategory(cat)}
                    aria-pressed={inventoryCategory === cat}
                    className={`text-[11px] px-3 py-1 rounded-full font-medium transition-colors ${
                      inventoryCategory === cat
                        ? "bg-primary text-on-primary"
                        : "bg-secondary-container text-on-secondary-container"
                    }`}
                  >
                    {cat} ({count})
                  </button>
                );
              })}
            </div>

            {/* Product list */}
            <div className="space-y-2">
              {filteredProducts.map((item) => (
                <div key={item.id} className="bg-surface-container-lowest rounded-xl border border-outline-variant/20 overflow-hidden">
                  <div className="flex items-center gap-3 p-3">
                    <div className="w-14 h-14 bg-secondary-container rounded-lg flex-shrink-0 overflow-hidden">
                      {item.image ? (
                        <img className="w-full h-full object-cover" src={item.image} alt={item.alt} loading="lazy" />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center">
                          <span className="material-symbols-outlined text-on-surface-variant text-[24px]">image</span>
                        </div>
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="font-semibold text-sm text-on-surface line-clamp-1">{item.name}</div>
                      <div className="text-xs text-on-surface-variant">{item.category}</div>
                      <div className="flex items-center gap-2 mt-1">
                        <span className="text-sm font-bold text-primary">{formatProductPrice(item.price, item.currency)}</span>
                        <span className={`text-[10px] px-2 py-0.5 rounded-full font-medium ${
                          item.stock > 5 ? "bg-green-100 text-green-700"
                          : item.stock > 0 ? "bg-yellow-100 text-yellow-700"
                          : "bg-red-100 text-red-700"
                        }`}>
                          {item.stock > 0 ? `${item.stock} en stock` : "Agotado"}
                        </span>
                      </div>
                    </div>
                    <div className="flex flex-col gap-1 flex-shrink-0">
                      <button
                        onClick={() => openEdit(item)}
                        className="w-8 h-8 flex items-center justify-center rounded-full bg-surface-container hover:bg-secondary-container text-on-surface-variant hover:text-primary active:scale-90 transition-all"
                        aria-label="Editar"
                      >
                        <span className="material-symbols-outlined text-[18px]">edit</span>
                      </button>
                      <button
                        onClick={() => handleDelete(item.id)}
                        disabled={isDeletingProduct}
                        aria-busy={isDeletingProduct && deletingId === item.id}
                        className={`w-8 h-8 flex items-center justify-center rounded-full active:scale-90 transition-all ${
                          deletingId === item.id
                            ? "bg-error text-on-error"
                            : "bg-surface-container hover:bg-error-container text-on-surface-variant hover:text-error"
                        }`}
                        aria-label={deletingId === item.id ? "Confirmar eliminación" : "Eliminar"}
                      >
                        <span className="material-symbols-outlined text-[18px]">
                          {deletingId === item.id ? "check" : "delete"}
                        </span>
                      </button>
                    </div>
                  </div>
                  {deletingId === item.id && (
                    <div className="flex items-center justify-between bg-error-container/40 px-4 py-2 border-t border-error/20">
                      <div className="min-w-0">
                        <span className="text-xs text-error font-medium">
                          {isDeletingProduct ? "Eliminando..." : `¿Eliminar "${item.name}"?`}
                        </span>
                        {productDeleteError && (
                          <p role="alert" className="mt-1 text-xs text-error">{productDeleteError}</p>
                        )}
                      </div>
                      <button
                        type="button"
                        disabled={isDeletingProduct}
                        onClick={() => {
                          setDeletingId(null);
                          setProductDeleteError("");
                        }}
                        className="text-xs text-on-surface-variant underline ml-4 disabled:opacity-50"
                      >
                        Cancelar
                      </button>
                    </div>
                  )}
                </div>
              ))}

              {adminProducts.length === 0 && (
                <div className="text-center py-16">
                  <span className="material-symbols-outlined text-5xl text-outline block mb-3">inventory_2</span>
                  <p className="text-on-surface-variant font-body-md">Sin productos. Agrega uno.</p>
                  <button onClick={openAdd} className="mt-4 bg-primary text-on-primary px-6 py-2 rounded-full font-label-md text-label-md active:scale-95 transition-all">
                    Agregar producto
                  </button>
                </div>
              )}
              {adminProducts.length > 0 && filteredProducts.length === 0 && (
                <div className="text-center py-12">
                  <p className="text-on-surface-variant font-body-md">No se encontraron artículos con esos filtros.</p>
                  <button
                    type="button"
                    onClick={() => {
                      setInventorySearch("");
                      setInventoryCategory("");
                    }}
                    className="mt-3 text-sm text-primary font-semibold underline"
                  >
                    Limpiar filtros
                  </button>
                </div>
              )}
            </div>
        </div>

        {/* ═══ CONFIG ═══ */}
        <div
          id="admin-panel-config"
          role="tabpanel"
          aria-labelledby="admin-tab-config"
          tabIndex={0}
          hidden={!isLoggedIn || activeTab !== "config"}
          className="space-y-stack-lg"
        >
            <h2 className="font-headline-sm text-headline-sm text-on-surface">Configuración</h2>

            {/* WhatsApp */}
            <section className="bg-primary-container/20 p-6 rounded-2xl border border-primary-container/40 space-y-4">
              <div className="flex items-center gap-3">
                <span className="material-symbols-outlined text-primary">chat_bubble</span>
                <h3 className="font-label-md text-label-md text-on-surface uppercase tracking-widest">WhatsApp</h3>
              </div>
              <p className="text-xs text-on-surface-variant leading-relaxed">
                Número al que llegarán los pedidos del carrito. Los clientes verán la lista de productos al abrir el chat.
              </p>
              <div className="space-y-1">
                <FieldLabel htmlFor="whatsapp-phone">Número de WhatsApp</FieldLabel>
                <input
                  id="whatsapp-phone"
                  type="tel"
                  inputMode="numeric"
                  maxLength={15}
                  value={waPhone}
                  aria-invalid={Boolean(waConfigError)}
                  aria-describedby={waConfigError ? "whatsapp-error" : "whatsapp-help"}
                  onChange={(e) => {
                    setWaPhone(e.target.value.replace(/\D/g, ""));
                    setWaSaved(false);
                    setWaConfigError("");
                  }}
                  placeholder="ej. 5491112345678"
                  className="w-full px-4 py-3 rounded-lg border border-outline-variant focus:border-primary text-sm bg-white outline-none transition-colors"
                />
                <p id="whatsapp-help" className="text-[11px] text-on-surface-variant pl-1">
                  Solo dígitos con código de país (sin + ni espacios). Argentina: <span className="font-semibold">549</span> + cód. área + número.
                </p>
              </div>
              <button
                onClick={() => {
                  const clean = waPhone.replace(/\D/g, "");
                  if (!/^[1-9]\d{7,14}$/.test(clean)) {
                    setWaConfigError("Ingresa un número internacional válido de 8 a 15 dígitos.");
                    return;
                  }
                  setWaPhone(clean);
                  setWaConfigError("");
                  setWaSaving(true);
                  updateConfig({ wa_phone: clean }, token)
                    .then(() => {
                      setConfigPhone(clean);
                      setWaSaved(true);
                      setTimeout(() => setWaSaved(false), 2000);
                    })
                    .catch((error: unknown) => {
                      console.error("Error al guardar el teléfono:", error);
                      if (error instanceof ApiError && error.status === 401) {
                        handleSessionExpired();
                        return;
                      }
                      setWaConfigError("No se pudo guardar el número. Inténtalo de nuevo.");
                    })
                    .finally(() => setWaSaving(false));
                }}
                disabled={waSaving}
                className="w-full bg-primary text-on-primary py-3 rounded-full font-label-md text-label-md shadow-lg active:scale-[0.98] transition-all"
              >
                {waSaving ? "Guardando..." : waSaved ? "¡Guardado!" : "Guardar Número"}
              </button>
              {waConfigError && <p id="whatsapp-error" role="alert" className="text-sm text-error">{waConfigError}</p>}
            </section>

            {/* Social links */}
            <section className="bg-surface-container-lowest p-6 rounded-2xl border border-outline-variant/20 space-y-4">
              <div className="flex items-center gap-3">
                <span className="material-symbols-outlined text-primary">link</span>
                <h3 className="font-label-md text-label-md text-on-surface uppercase tracking-widest">Redes Sociales</h3>
              </div>
              <div className="space-y-3">
                <div className="space-y-1">
                  <FieldLabel htmlFor="instagram-url">Instagram</FieldLabel>
                  <input
                    id="instagram-url"
                    type="url"
                    value={igLink}
                    aria-invalid={Boolean(socialConfigError)}
                    aria-describedby={socialConfigError ? "social-error" : undefined}
                    onChange={(e) => {
                      setIgLink(e.target.value);
                      setSocialSaved(false);
                      setSocialConfigError("");
                    }}
                    placeholder="https://www.instagram.com/tu-cuenta/"
                    className="w-full px-4 py-3 rounded-lg border border-outline-variant focus:border-primary text-sm bg-white outline-none transition-colors"
                  />
                </div>
                <div className="space-y-1">
                  <FieldLabel htmlFor="tiktok-url">TikTok</FieldLabel>
                  <input
                    id="tiktok-url"
                    type="url"
                    value={ttLink}
                    aria-invalid={Boolean(socialConfigError)}
                    aria-describedby={socialConfigError ? "social-error" : undefined}
                    onChange={(e) => {
                      setTtLink(e.target.value);
                      setSocialSaved(false);
                      setSocialConfigError("");
                    }}
                    placeholder="https://www.tiktok.com/@tu-cuenta"
                    className="w-full px-4 py-3 rounded-lg border border-outline-variant focus:border-primary text-sm bg-white outline-none transition-colors"
                  />
                </div>
              </div>
              <button
                onClick={() => {
                  if (!isValidHttpsUrl(igLink, ["instagram.com"]) || !isValidHttpsUrl(ttLink, ["tiktok.com"])) {
                    setSocialConfigError("Ingresa URLs HTTPS válidas de Instagram y TikTok.");
                    return;
                  }
                  setSocialConfigError("");
                  setSocialSaving(true);
                  updateConfig({ instagram_url: igLink.trim(), tiktok_url: ttLink.trim() }, token)
                    .then((savedConfig) => {
                      setSocialLinks(savedConfig.instagram_url || igLink.trim(), savedConfig.tiktok_url || ttLink.trim());
                      setSocialSaved(true);
                      setTimeout(() => setSocialSaved(false), 2000);
                    })
                    .catch((error: unknown) => {
                      console.error("Error al guardar los enlaces sociales:", error);
                      if (error instanceof ApiError && error.status === 401) {
                        handleSessionExpired();
                        return;
                      }
                      setSocialConfigError("No se pudieron guardar los enlaces. Inténtalo de nuevo.");
                    })
                    .finally(() => setSocialSaving(false));
                }}
                disabled={socialSaving}
                className="w-full border border-primary text-primary py-3 rounded-full font-label-md text-label-md hover:bg-primary/5 active:scale-[0.98] transition-all"
              >
                {socialSaving ? "Guardando..." : socialSaved ? "¡Guardado!" : "Guardar enlaces"}
              </button>
              {socialConfigError && <p id="social-error" role="alert" className="text-sm text-error">{socialConfigError}</p>}
            </section>

            {/* Marketing / Offers */}
            <section className="bg-surface-container-lowest p-6 rounded-2xl border border-outline-variant/20 space-y-4">
              <div className="flex items-center gap-3">
                <span className="material-symbols-outlined text-primary">campaign</span>
                <h3 className="font-label-md text-label-md text-on-surface uppercase tracking-widest">Ofertas y banner</h3>
              </div>

              <div className="space-y-3">
                <div className="space-y-1">
                  <FieldLabel htmlFor="promo-badge">Badge / oferta</FieldLabel>
                  <input
                    id="promo-badge"
                    type="text"
                    value={promoBadge}
                    onChange={(e) => setPromoBadge(e.target.value)}
                    className="w-full px-4 py-3 rounded-lg border border-outline-variant focus:border-primary text-sm bg-white outline-none transition-colors"
                  />
                </div>
                <div className="space-y-1">
                  <FieldLabel htmlFor="promo-title">Título del banner</FieldLabel>
                  <input
                    id="promo-title"
                    type="text"
                    value={promoTitle}
                    onChange={(e) => setPromoTitle(e.target.value)}
                    className="w-full px-4 py-3 rounded-lg border border-outline-variant focus:border-primary text-sm bg-white outline-none transition-colors"
                  />
                </div>
                <div className="space-y-1">
                  <FieldLabel htmlFor="promo-subtitle">Texto secundario</FieldLabel>
                  <textarea
                    id="promo-subtitle"
                    value={promoSubtitle}
                    onChange={(e) => setPromoSubtitle(e.target.value)}
                    rows={3}
                    className="w-full px-4 py-3 rounded-lg border border-outline-variant focus:border-primary text-sm bg-white outline-none transition-colors resize-none"
                  />
                </div>
                <div className="space-y-1">
                  <FieldLabel htmlFor="banner-image-url">URL de imagen del banner</FieldLabel>
                  <input
                    id="banner-image-url"
                    type="url"
                    value={bannerImageUrl}
                    aria-invalid={Boolean(marketingConfigError)}
                    aria-describedby={marketingConfigError ? "marketing-error" : undefined}
                    onChange={(e) => {
                      setBannerImageUrl(e.target.value);
                      setMarketingSaved(false);
                      setMarketingConfigError("");
                    }}
                    className="w-full px-4 py-3 rounded-lg border border-outline-variant focus:border-primary text-sm bg-white outline-none transition-colors"
                  />
                </div>
                <div className="space-y-1">
                  <FieldLabel htmlFor="promo-cta">Texto del botón</FieldLabel>
                  <input
                    id="promo-cta"
                    type="text"
                    value={promoCta}
                    onChange={(e) => setPromoCta(e.target.value)}
                    className="w-full px-4 py-3 rounded-lg border border-outline-variant focus:border-primary text-sm bg-white outline-none transition-colors"
                  />
                </div>
              </div>

              <button
                onClick={() => {
                  if (!isValidHttpsUrl(bannerImageUrl)) {
                    setMarketingConfigError("Ingresa una URL HTTPS válida para la imagen del banner.");
                    return;
                  }
                  setMarketingConfigError("");
                  setMarketingSaving(true);
                  updateConfig(
                    {
                      promo_badge: promoBadge.trim(),
                      promo_title: promoTitle.trim(),
                      promo_subtitle: promoSubtitle.trim(),
                      banner_image_url: bannerImageUrl.trim(),
                      promo_cta: promoCta.trim(),
                    },
                    token
                  )
                    .then((savedConfig) => {
                      setMarketingConfig(
                        savedConfig.promo_badge || promoBadge.trim() || configPromoBadge,
                        savedConfig.promo_title || promoTitle.trim() || configPromoTitle,
                        savedConfig.promo_subtitle || promoSubtitle.trim() || configPromoSubtitle,
                        savedConfig.banner_image_url || bannerImageUrl.trim() || configBannerImageUrl,
                        savedConfig.promo_cta || promoCta.trim() || configPromoCta
                      );
                      setMarketingSaved(true);
                      setTimeout(() => setMarketingSaved(false), 2000);
                    })
                    .catch((error: unknown) => {
                      console.error("Error al guardar la promoción:", error);
                      if (error instanceof ApiError && error.status === 401) {
                        handleSessionExpired();
                        return;
                      }
                      setMarketingConfigError("No se pudo guardar el banner. Inténtalo de nuevo.");
                    })
                    .finally(() => setMarketingSaving(false));
                }}
                disabled={marketingSaving}
                className="w-full bg-primary text-on-primary py-3 rounded-full font-label-md text-label-md shadow-lg active:scale-[0.98] transition-all"
              >
                {marketingSaving ? "Guardando..." : marketingSaved ? "¡Guardado!" : "Guardar ofertas y banner"}
              </button>
              {marketingConfigError && <p id="marketing-error" role="alert" className="text-sm text-error">{marketingConfigError}</p>}
            </section>

            {/* Session */}
            <section className="bg-surface-container p-6 rounded-2xl border border-outline-variant/20 space-y-3">
              <div className="flex items-center gap-3">
                <span className="material-symbols-outlined text-on-surface-variant">key</span>
                <h3 className="font-label-md text-label-md text-on-surface uppercase tracking-widest">Sesión</h3>
              </div>
              <p className="text-xs text-on-surface-variant leading-relaxed">
                La autenticación se valida en el backend. La sesión se cierra automáticamente cuando el token expira (8 horas).
              </p>
              <button
                onClick={handleLogout}
                className="flex items-center gap-2 text-sm text-error hover:opacity-80 active:scale-95 transition-all font-semibold"
              >
                <span className="material-symbols-outlined text-[18px]">logout</span>
                Cerrar sesión
              </button>
            </section>
        </div>
      </main>

      {/* ── Full-page product editor ── */}
      {fullEditProduct && (
        <div className="fixed inset-0 z-[60] bg-background overflow-y-auto">
          <AdminProductEditPage
            product={fullEditProduct}
            isNewProduct={isNewProduct}
            token={token}
            isSaving={isSavingProduct}
            saveError={productSaveError}
            onSave={handleSaveProduct}
            onClose={() => setFullEditProduct(null)}
            onSessionExpired={handleSessionExpired}
          />
        </div>
      )}
    </div>
  );
}

