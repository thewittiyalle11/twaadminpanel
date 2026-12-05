'use client';

import {
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  Bell,
  Boxes,
  Check,
  ChevronDown,
  CircleDollarSign,
  ExternalLink,
  Facebook,
  Filter,
  Image as ImageIcon,
  Instagram,
  LoaderCircle,
  LogOut,
  Menu,
  MessageSquareQuote,
  PackageCheck,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  Search,
  ShoppingBag,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  TriangleAlert,
  Truck,
  UsersRound,
  X,
} from 'lucide-react';
import Image from 'next/image';
import { FormEvent, ReactNode, useCallback, useEffect, useMemo, useState } from 'react';
import {
  adminApi,
  type Banner,
  type Category,
  type Customer,
  type CreateProductInput,
  type Order,
  type OrderStatus,
  type Product,
  type SalesAnalytics,
  type Section,
  type SocialSettings,
  type Testimonial,
} from '@/lib/admin-api';

const navigation: { id: Section; label: string; icon: typeof Boxes }[] = [
  { id: 'overview', label: 'Overview', icon: Sparkles },
  { id: 'products', label: 'Products', icon: Boxes },
  { id: 'orders', label: 'Orders', icon: ShoppingBag },
  { id: 'customers', label: 'Customers', icon: UsersRound },
  { id: 'content', label: 'Storefront content', icon: ImageIcon },
];

const statusOptions: OrderStatus[] = [
  'pending',
  'confirmed',
  'processing',
  'shipped',
  'delivered',
  'cancelled',
  'returned',
];
const sizes = ['XS', 'S', 'M', 'L', 'XL', 'XXL'];

const money = (value?: number) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(value ?? 0);

const shortDate = (value?: string) =>
  value
    ? new Intl.DateTimeFormat('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }).format(
        new Date(value)
      )
    : '—';

const stockCount = (product: Product) =>
  product.sizes.reduce((total, size) => total + Math.max(0, size.stock), 0);

function initials(name: string) {
  return name
    .split(' ')
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
}

function formatStatus(status: string) {
  return status.replaceAll('_', ' ').replace(/^\w/, (letter) => letter.toUpperCase());
}

export default function AdminPanel() {
  const [section, setSection] = useState<Section>('overview');
  const [analytics, setAnalytics] = useState<SalesAnalytics | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [banners, setBanners] = useState<Banner[]>([]);
  const [testimonials, setTestimonials] = useState<Testimonial[]>([]);
  const [social, setSocial] = useState<SocialSettings | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [modal, setModal] = useState<{ kind: string; value?: unknown } | null>(null);
  const [notice, setNotice] = useState('');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [authenticated, setAuthenticated] = useState(false);
  const [checkingSession, setCheckingSession] = useState(true);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      fetch('/api/admin/session')
        .then(async (response) => {
          const result = (await response.json()) as { authenticated?: boolean };
          setAuthenticated(response.ok && Boolean(result.authenticated));
        })
        .catch(() => setAuthenticated(false))
        .finally(() => setCheckingSession(false));
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      switch (section) {
        case 'overview':
          setAnalytics(await adminApi.analytics());
          break;
        case 'products': {
          const [productRows, categoryRows] = await Promise.all([
            adminApi.products(),
            adminApi.categories(),
          ]);
          setProducts(productRows);
          setCategories(categoryRows);
          break;
        }
        case 'orders':
          setOrders(await adminApi.orders());
          break;
        case 'customers':
          setCustomers(await adminApi.customers());
          break;
        case 'content': {
          const [bannerRows, testimonialRows, socialSettings] = await Promise.all([
            adminApi.banners(),
            adminApi.testimonials(),
            adminApi.socialSettings(),
          ]);
          setBanners(bannerRows);
          setTestimonials(testimonialRows);
          setSocial(socialSettings);
          break;
        }
      }
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : 'Unable to load store data. Please try again.'
      );
    } finally {
      setLoading(false);
    }
  }, [section]);

  useEffect(() => {
    if (!authenticated) return;
    const timer = window.setTimeout(() => void refresh(), 0);
    return () => window.clearTimeout(timer);
  }, [authenticated, refresh]);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(''), 3500);
    return () => window.clearTimeout(timer);
  }, [notice]);

  async function signOut() {
    await fetch('/api/admin/session', { method: 'DELETE' });
    setAuthenticated(false);
    setAnalytics(null);
    setProducts([]);
    setOrders([]);
    setCustomers([]);
    setBanners([]);
    setTestimonials([]);
    setSocial(null);
  }

  const filteredProducts = useMemo(
    () => products.filter((product) => `${product.name} ${product.slug}`.toLowerCase().includes(search.toLowerCase())),
    [products, search]
  );
  const filteredOrders = useMemo(
    () =>
      orders.filter((order) =>
        `${order.orderNumber} ${order.shippingAddress?.fullName ?? ''}`
          .toLowerCase()
          .includes(search.toLowerCase())
      ),
    [orders, search]
  );
  const filteredCustomers = useMemo(
    () =>
      customers.filter((customer) =>
        `${customer.name} ${customer.email}`.toLowerCase().includes(search.toLowerCase())
      ),
    [customers, search]
  );

  async function runAction(action: () => Promise<unknown>, message: string) {
    try {
      await action();
      setModal(null);
      setNotice(message);
      await refresh();
    } catch (requestError) {
      setError(
        requestError instanceof Error ? requestError.message : 'The change could not be saved.'
      );
    }
  }

  function chooseSection(next: Section) {
    setSection(next);
    setSearch('');
    setError('');
    setMobileNavOpen(false);
  }

  const sectionName = navigation.find((item) => item.id === section)?.label ?? 'Overview';
  const todayLabel = new Intl.DateTimeFormat('en-GB', {
    weekday: 'long',
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  }).format(new Date()).toUpperCase();

  if (checkingSession) {
    return <div className="auth-loading"><LoaderCircle className="spin" size={24} />Checking admin session…</div>;
  }
  if (!authenticated) {
    return <AdminLogin onAuthenticated={() => setAuthenticated(true)} />;
  }

  return (
    <div className="admin-shell">
      <aside className={`sidebar ${mobileNavOpen ? 'sidebar-open' : ''}`}>
        <div className="brand-lockup">
          <div className="brand-mark">t.</div>
          <div>
            <div className="brand-name">TWA ATELIER</div>
            <div className="brand-caption">STORE ADMIN</div>
          </div>
          <button className="icon-button mobile-close" onClick={() => setMobileNavOpen(false)} aria-label="Close navigation">
            <X size={18} />
          </button>
        </div>

        <div className="workspace-label">WORKSPACE</div>
        <nav className="nav-list" aria-label="Main navigation">
          {navigation.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              className={`nav-item ${section === id ? 'nav-item-active' : ''}`}
              onClick={() => chooseSection(id)}
            >
              <Icon size={18} strokeWidth={1.8} />
              <span>{label}</span>
              {id === 'orders' && analytics?.ordersToday ? (
                <span className="nav-count">{analytics.ordersToday}</span>
              ) : null}
            </button>
          ))}
        </nav>

        <div className="sidebar-bottom">
          <div className="season-card">
            <div className="season-card-top">
              <span className="season-indicator" />
              <span>LIVE SEASON</span>
            </div>
            <strong>Winter ’26</strong>
            <span className="season-card-caption">Your storefront is looking good.</span>
            <button onClick={() => chooseSection('content')}>
              Update campaign <ArrowRight size={14} />
            </button>
          </div>
          <div className="profile-row">
            <div className="avatar avatar-admin">AK</div>
            <div className="profile-copy">
              <strong>Atelier Keeper</strong>
              <span>Store administrator</span>
            </div>
            <ChevronDown size={16} className="muted-icon" />
          </div>
        </div>
      </aside>

      <main className="main-area">
        <header className="topbar">
          <button className="icon-button menu-button" onClick={() => setMobileNavOpen(true)} aria-label="Open navigation">
            <Menu size={20} />
          </button>
          <div className="breadcrumbs">
            <span>Store</span>
            <span className="breadcrumb-divider">/</span>
            <strong>{sectionName}</strong>
          </div>
          <div className="topbar-right">
            <a className="store-link" href={process.env.NEXT_PUBLIC_STOREFRONT_URL ?? 'http://localhost:3001'} target="_blank" rel="noreferrer">
              View storefront <ExternalLink size={14} />
            </a>
            <button className="icon-button notification-button" aria-label="Notifications">
              <Bell size={18} />
              <span />
            </button>
            <button className="sign-out-button" onClick={() => void signOut()}><LogOut size={15} /> Sign out</button>
            <div className="avatar avatar-small">AK</div>
          </div>
        </header>

        <div className="page-content">
          <div className="page-heading">
            <div>
              <div className="eyebrow">{todayLabel}</div>
              <h1>{section === 'overview' ? 'Good morning, Atelier Keeper' : sectionName}</h1>
              <p>
                {section === 'overview'
                  ? 'Here’s what’s happening with your store today.'
                  : pageDescription(section)}
              </p>
            </div>
            <button className="button button-quiet refresh-button" onClick={() => void refresh()} disabled={loading}>
              <RefreshCw size={15} className={loading ? 'spin' : ''} />
              Refresh
            </button>
          </div>

          {error ? (
            <div className="error-banner" role="alert">
              <TriangleAlert size={18} />
              <span>{error}. Check the admin API connection and try again.</span>
              <button onClick={() => void refresh()}>Retry</button>
            </div>
          ) : null}

          {loading && !error ? (
            <div className="loading-state"><LoaderCircle className="spin" size={24} /> Loading store data…</div>
          ) : (
            <>
              {section === 'overview' && (
                <Overview analytics={analytics} products={products} onNavigate={chooseSection} />
              )}
              {section === 'products' && (
                <ProductsView
                  products={filteredProducts}
                  categories={categories}
                  search={search}
                  setSearch={setSearch}
                  onCreate={() => setModal({ kind: 'product' })}
                  onEdit={(product) => setModal({ kind: 'product', value: product })}
                  onDelete={(product) => {
                    if (window.confirm(`Delete “${product.name}”? This cannot be undone.`)) {
                      void runAction(() => adminApi.deleteProduct(product.id), 'Product deleted.');
                    }
                  }}
                  onAvailability={(product) =>
                    void runAction(
                      () => adminApi.updateProduct(product.id, { isActive: !product.isActive }),
                      product.isActive ? 'Product hidden from storefront.' : 'Product is now available.'
                    )
                  }
                />
              )}
              {section === 'orders' && (
                <OrdersView
                  orders={filteredOrders}
                  search={search}
                  setSearch={setSearch}
                  onStatusChange={(order, status) =>
                    void runAction(() => adminApi.updateOrder(order.id, status), 'Order status updated.')
                  }
                  onTrack={(order) => setModal({ kind: 'tracking', value: order })}
                />
              )}
              {section === 'customers' && (
                <CustomersView
                  customers={filteredCustomers}
                  search={search}
                  setSearch={setSearch}
                  onCreate={() => setModal({ kind: 'customer' })}
                  onEdit={(customer) => setModal({ kind: 'customer', value: customer })}
                  onToggle={(customer) =>
                    void runAction(
                      () => adminApi.updateCustomer(customer.id, { isBlocked: !customer.isBlocked }),
                      customer.isBlocked ? 'Customer account restored.' : 'Customer account blocked.'
                    )
                  }
                  onDelete={(customer) => {
                    if (window.confirm(`Delete ${customer.name} from the customer database?`)) {
                      void runAction(() => adminApi.deleteCustomer(customer.id), 'Customer deleted.');
                    }
                  }}
                />
              )}
              {section === 'content' && (
                <ContentView
                  banners={banners}
                  testimonials={testimonials}
                  social={social}
                  onCreateBanner={() => setModal({ kind: 'banner' })}
                  onEditBanner={(banner) => setModal({ kind: 'banner', value: banner })}
                  onDeleteBanner={(banner) => {
                    if (window.confirm(`Delete the “${banner.title}” banner?`)) {
                      void runAction(() => adminApi.deleteBanner(banner.id), 'Banner deleted.');
                    }
                  }}
                  onCreateTestimonial={() => setModal({ kind: 'testimonial' })}
                  onEditTestimonial={(testimonial) => setModal({ kind: 'testimonial', value: testimonial })}
                  onDeleteTestimonial={(testimonial) => {
                    if (window.confirm(`Delete the testimonial from ${testimonial.customerName}?`)) {
                      void runAction(() => adminApi.deleteTestimonial(testimonial.id), 'Testimonial deleted.');
                    }
                  }}
                  onSaveSocial={(input) =>
                    void runAction(() => adminApi.updateSocialSettings(input), 'Social links saved.')
                  }
                />
              )}
            </>
          )}
        </div>
      </main>

      {mobileNavOpen ? <button className="mobile-backdrop" onClick={() => setMobileNavOpen(false)} aria-label="Close navigation" /> : null}
      {notice ? <div className="toast"><Check size={17} />{notice}</div> : null}

      {modal?.kind === 'product' ? (
        <ProductModal
          product={modal.value as Product | undefined}
          categories={categories}
          onClose={() => setModal(null)}
          onSave={(payload, id) =>
            void runAction(
              () => (id ? adminApi.updateProduct(id, payload) : adminApi.createProduct(payload as CreateProductInput)),
              id ? 'Product changes saved.' : 'Product added to your catalogue.'
            )
          }
        />
      ) : null}
      {modal?.kind === 'customer' ? (
        <CustomerModal
          customer={modal.value as Customer | undefined}
          onClose={() => setModal(null)}
          onSave={(payload, id) =>
            void runAction(
              () =>
                id
                  ? adminApi.updateCustomer(id, payload)
                  : adminApi.createCustomer(payload as Parameters<typeof adminApi.createCustomer>[0]),
              id ? 'Customer details saved.' : 'Customer added.'
            )
          }
        />
      ) : null}
      {modal?.kind === 'banner' ? (
        <BannerModal
          banner={modal.value as Banner | undefined}
          onClose={() => setModal(null)}
          onSave={(payload, id) =>
            void runAction(
              () => (id ? adminApi.updateBanner(id, payload) : adminApi.createBanner(payload as Omit<Banner, 'id'>)),
              id ? 'Banner changes saved.' : 'Banner added to the storefront.'
            )
          }
        />
      ) : null}
      {modal?.kind === 'testimonial' ? (
        <TestimonialModal
          testimonial={modal.value as Testimonial | undefined}
          onClose={() => setModal(null)}
          onSave={(payload, id) =>
            void runAction(
              () =>
                id
                  ? adminApi.updateTestimonial(id, payload)
                  : adminApi.createTestimonial(payload as Omit<Testimonial, 'id'>),
              id ? 'Testimonial changes saved.' : 'Testimonial added.'
            )
          }
        />
      ) : null}
      {modal?.kind === 'tracking' ? (
        <TrackingModal
          order={modal.value as Order}
          onClose={() => setModal(null)}
          onSave={(trackingNumber) =>
            void runAction(
              () => adminApi.shipOrder((modal.value as Order).id, trackingNumber),
              'Tracking details saved.'
            )
          }
        />
      ) : null}
    </div>
  );
}

function pageDescription(section: Section) {
  const descriptions: Record<Section, string> = {
    overview: 'Your daily store snapshot.',
    products: 'Manage your catalogue, pricing, and size-level availability.',
    orders: 'Review fulfilment, update order status, and share tracking details.',
    customers: 'Keep customer records and account access up to date.',
    content: 'Keep your seasonal campaign and storefront story fresh.',
  };
  return descriptions[section];
}

function Overview({
  analytics,
  products,
  onNavigate,
}: {
  analytics: SalesAnalytics | null;
  products: Product[];
  onNavigate: (section: Section) => void;
}) {
  const metrics = [
    { title: 'Revenue today', value: money(analytics?.revenueToday), note: 'Since midnight', icon: CircleDollarSign, tone: 'sage' },
    { title: 'Orders today', value: String(analytics?.ordersToday ?? '—'), note: `${analytics?.totalOrders ?? '—'} all-time orders`, icon: ShoppingBag, tone: 'peach' },
    { title: 'This month', value: money(analytics?.revenueThisMonth), note: 'Month to date', icon: ArrowUpRight, tone: 'lavender' },
    { title: 'Low stock', value: String(analytics?.lowStockProducts?.length ?? '—'), note: 'Items need a restock', icon: TriangleAlert, tone: 'sand' },
  ];
  const maxRevenue = Math.max(1, ...(analytics?.revenueByCategory ?? []).map((item) => item.revenue));
  const lowStock = analytics?.lowStockProducts ?? [];
  const inventory = products.slice(0, 4);

  return (
    <div className="overview-stack">
      <section className="metric-grid">
        {metrics.map(({ title, value, note, icon: Icon, tone }, index) => (
          <article className="metric-card" key={title}>
            <div className="metric-top">
              <span>{title}</span>
              <span className={`metric-icon ${tone}`}><Icon size={17} strokeWidth={1.8} /></span>
            </div>
            <strong className="metric-value">{value}</strong>
            <div className="metric-note">
              {index === 0 && analytics?.revenueToday ? <span className="trend-positive"><ArrowUpRight size={13} /> 8.2%</span> : null}
              {note}
            </div>
          </article>
        ))}
      </section>

      <section className="dashboard-grid">
        <article className="panel revenue-panel">
          <div className="panel-heading">
            <div>
              <div className="eyebrow">PERFORMANCE</div>
              <h2>Revenue by category</h2>
            </div>
            <button className="period-button">This month <ChevronDown size={14} /></button>
          </div>
          <div className="revenue-total">{money(analytics?.revenueThisMonth)} <span><ArrowUpRight size={14} /> 12.4%</span></div>
          <div className="bar-chart">
            {(analytics?.revenueByCategory ?? []).length ? (
              analytics!.revenueByCategory.map((row, index) => (
                <div className="bar-row" key={row.category}>
                  <span>{row.category}</span>
                  <div className="bar-track"><span style={{ width: `${(row.revenue / maxRevenue) * 100}%` }} className={`chart-bar chart-bar-${index % 4}`} /></div>
                  <strong>{money(row.revenue)}</strong>
                </div>
              ))
            ) : (
              <div className="chart-empty">Revenue by category will appear when data is available.</div>
            )}
          </div>
          <div className="chart-footer"><span><span className="legend-dot" /> Revenue</span><span>Updated just now</span></div>
        </article>

        <article className="panel low-stock-panel">
          <div className="panel-heading">
            <div>
              <div className="eyebrow">INVENTORY ALERT</div>
              <h2>Restock soon</h2>
            </div>
            <button className="text-link" onClick={() => onNavigate('products')}>All products <ArrowRight size={14} /></button>
          </div>
          <div className="stock-list">
            {lowStock.length ? lowStock.slice(0, 4).map((item) => (
              <div className="stock-row" key={item.id}>
                <div className="stock-product-thumb"><Boxes size={16} /></div>
                <div className="stock-product-name"><strong>{item.name}</strong><span>Inventory running low</span></div>
                <span className="stock-pill">{item.stock} left</span>
              </div>
            )) : <div className="chart-empty">No low-stock alerts right now.</div>}
          </div>
          <button className="inventory-link" onClick={() => onNavigate('products')}><PackageCheck size={16} /> View inventory <ArrowRight size={14} /></button>
        </article>
      </section>

      <section className="panel inventory-panel">
        <div className="panel-heading">
          <div>
            <div className="eyebrow">RECENTLY UPDATED</div>
            <h2>Product inventory</h2>
          </div>
          <button className="text-link" onClick={() => onNavigate('products')}>Manage products <ArrowRight size={14} /></button>
        </div>
        {inventory.length ? (
          <div className="table-scroll">
            <table>
              <thead><tr><th>PRODUCT</th><th>PRICE</th><th>IN STOCK</th><th>STATUS</th><th /></tr></thead>
              <tbody>
                {inventory.map((product) => (
                  <tr key={product.id}>
                    <td><ProductCell product={product} /></td>
                    <td>{money(product.effectivePrice ?? product.basePrice)}</td>
                    <td>{stockCount(product)} units</td>
                    <td><StatusPill value={product.isActive ? 'active' : 'hidden'} /></td>
                    <td><button className="row-arrow" onClick={() => onNavigate('products')} aria-label={`View ${product.name}`}><ArrowRight size={16} /></button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <div className="empty-inline">Your product catalogue will appear here.</div>}
      </section>
    </div>
  );
}

function ProductsView({
  products,
  categories,
  search,
  setSearch,
  onCreate,
  onEdit,
  onDelete,
  onAvailability,
}: {
  products: Product[];
  categories: Category[];
  search: string;
  setSearch: (value: string) => void;
  onCreate: () => void;
  onEdit: (product: Product) => void;
  onDelete: (product: Product) => void;
  onAvailability: (product: Product) => void;
}) {
  const [activeFilter, setActiveFilter] = useState<'all' | 'active' | 'hidden'>('all');
  const visibleProducts = products.filter((product) =>
    activeFilter === 'all' ? true : activeFilter === 'active' ? product.isActive : !product.isActive
  );
  return (
    <section className="panel listing-panel">
      <div className="listing-toolbar">
        <div className="search-box"><Search size={16} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search products..." /></div>
        <div className="toolbar-right">
          <div className="filter-control"><Filter size={15} /><select value={activeFilter} onChange={(event) => setActiveFilter(event.target.value as typeof activeFilter)} aria-label="Filter products"><option value="all">All products</option><option value="active">Available</option><option value="hidden">Hidden</option></select><ChevronDown size={13} /></div>
          <button className="button button-primary" onClick={onCreate}><Plus size={16} /> Add product</button>
        </div>
      </div>
      <div className="table-scroll">
        <table>
          <thead><tr><th>PRODUCT</th><th>CATEGORY</th><th>PRICE</th><th>INVENTORY</th><th>AVAILABILITY</th><th className="actions-heading">ACTIONS</th></tr></thead>
          <tbody>
            {visibleProducts.map((product) => (
              <tr key={product.id}>
                <td><ProductCell product={product} /></td>
                <td><span className="category-label">{categories.find((category) => category.id === product.categoryId)?.name ?? product.categoryId}</span></td>
                <td><strong>{money(product.effectivePrice ?? product.basePrice)}</strong>{product.discountPercent > 0 && <span className="old-price">{money(product.basePrice)}</span>}</td>
                <td><strong>{stockCount(product)}</strong><span className="muted-subtext"> across {product.sizes.length} sizes</span></td>
                <td><button className="availability-control" onClick={() => onAvailability(product)}><span className={`toggle ${product.isActive ? 'toggle-on' : ''}`} /><span>{product.isActive ? 'Available' : 'Hidden'}</span></button></td>
                <td><div className="row-actions"><button className="row-action" title="Edit product" onClick={() => onEdit(product)}><Pencil size={15} /></button><button className="row-action danger-action" title="Delete product" onClick={() => onDelete(product)}><Trash2 size={15} /></button></div></td>
              </tr>
            ))}
          </tbody>
        </table>
        {!visibleProducts.length ? <EmptyState title="No products found" message="Try a different search, or add your first product." /> : null}
      </div>
      <div className="table-foot"><span>Showing <strong>{visibleProducts.length}</strong> of {products.length} products</span><span>Inventory is tracked by size</span></div>
    </section>
  );
}

function OrdersView({
  orders,
  search,
  setSearch,
  onStatusChange,
  onTrack,
}: {
  orders: Order[];
  search: string;
  setSearch: (value: string) => void;
  onStatusChange: (order: Order, status: OrderStatus) => void;
  onTrack: (order: Order) => void;
}) {
  const [statusFilter, setStatusFilter] = useState('all');
  const visibleOrders = orders.filter((order) => statusFilter === 'all' || order.status === statusFilter);
  return (
    <section className="panel listing-panel">
      <div className="listing-toolbar">
        <div className="search-box"><Search size={16} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search order or customer..." /></div>
        <div className="toolbar-right">
          <div className="filter-control"><Filter size={15} /><select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)} aria-label="Filter orders"><option value="all">All statuses</option>{statusOptions.map((status) => <option value={status} key={status}>{formatStatus(status)}</option>)}</select><ChevronDown size={13} /></div>
          <button className="button button-secondary" onClick={() => window.print()}><SlidersHorizontal size={15} /> Export list</button>
        </div>
      </div>
      <div className="table-scroll">
        <table>
          <thead><tr><th>ORDER</th><th>CUSTOMER</th><th>DATE</th><th>TOTAL</th><th>PAYMENT</th><th>STATUS</th><th>TRACKING</th></tr></thead>
          <tbody>
            {visibleOrders.map((order) => (
              <tr key={order.id}>
                <td><strong className="order-number">#{order.orderNumber}</strong><span className="muted-subtext">{order.items?.length ?? 0} items</span></td>
                <td><span className="customer-name">{order.shippingAddress?.fullName ?? 'Customer'}</span><span className="muted-subtext">{order.shippingAddress?.city ?? ''}</span></td>
                <td>{shortDate(order.createdAt)}</td>
                <td><strong>{money(order.summary?.grandTotal)}</strong></td>
                <td><StatusPill value={order.paymentStatus} /></td>
                <td><select className={`status-select status-${order.status}`} value={order.status} onChange={(event) => onStatusChange(order, event.target.value as OrderStatus)} aria-label={`Update status for ${order.orderNumber}`}>{statusOptions.map((status) => <option key={status} value={status}>{formatStatus(status)}</option>)}</select></td>
                <td>{order.trackingNumber ? <button className="tracking-link" onClick={() => onTrack(order)}>{order.trackingNumber}<Pencil size={12} /></button> : <button className="add-tracking" onClick={() => onTrack(order)}><Truck size={14} /> Add tracking</button>}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {!visibleOrders.length ? <EmptyState title="No orders found" message="Orders will show here as customers check out." /> : null}
      </div>
      <div className="table-foot"><span><strong>{visibleOrders.length}</strong> orders</span><span>Orders are sorted by latest first</span></div>
    </section>
  );
}

function CustomersView({
  customers,
  search,
  setSearch,
  onCreate,
  onEdit,
  onToggle,
  onDelete,
}: {
  customers: Customer[];
  search: string;
  setSearch: (value: string) => void;
  onCreate: () => void;
  onEdit: (customer: Customer) => void;
  onToggle: (customer: Customer) => void;
  onDelete: (customer: Customer) => void;
}) {
  return (
    <section className="panel listing-panel">
      <div className="listing-toolbar">
        <div className="search-box"><Search size={16} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search customers..." /></div>
        <div className="toolbar-right"><button className="button button-primary" onClick={onCreate}><Plus size={16} /> Add customer</button></div>
      </div>
      <div className="table-scroll">
        <table>
          <thead><tr><th>CUSTOMER</th><th>CONTACT</th><th>ROLE</th><th>JOINED</th><th>ACCOUNT</th><th className="actions-heading">ACTIONS</th></tr></thead>
          <tbody>
            {customers.map((customer) => (
              <tr key={customer.id}>
                <td><div className="customer-cell"><div className="avatar customer-avatar">{initials(customer.name)}</div><strong>{customer.name}</strong></div></td>
                <td><span>{customer.email}</span><span className="muted-subtext">{customer.phone ?? 'No phone number'}</span></td>
                <td><span className="role-tag">{customer.adminRole ?? customer.role}</span></td>
                <td>{shortDate(customer.createdAt)}</td>
                <td><StatusPill value={customer.isBlocked ? 'blocked' : 'active'} /></td>
                <td><div className="row-actions"><button className="row-action" title="Edit customer" onClick={() => onEdit(customer)}><Pencil size={15} /></button><button className="row-action" title={customer.isBlocked ? 'Unblock customer' : 'Block customer'} onClick={() => onToggle(customer)}><UsersRound size={15} /></button><button className="row-action danger-action" title="Delete customer" onClick={() => onDelete(customer)}><Trash2 size={15} /></button></div></td>
              </tr>
            ))}
          </tbody>
        </table>
        {!customers.length ? <EmptyState title="No customers found" message="Customer records will appear here after sign-up." /> : null}
      </div>
      <div className="table-foot"><span><strong>{customers.length}</strong> customer accounts</span><span>Personal information is only visible to admins</span></div>
    </section>
  );
}

function ContentView({
  banners,
  testimonials,
  social,
  onCreateBanner,
  onEditBanner,
  onDeleteBanner,
  onCreateTestimonial,
  onEditTestimonial,
  onDeleteTestimonial,
  onSaveSocial,
}: {
  banners: Banner[];
  testimonials: Testimonial[];
  social: SocialSettings | null;
  onCreateBanner: () => void;
  onEditBanner: (banner: Banner) => void;
  onDeleteBanner: (banner: Banner) => void;
  onCreateTestimonial: () => void;
  onEditTestimonial: (testimonial: Testimonial) => void;
  onDeleteTestimonial: (testimonial: Testimonial) => void;
  onSaveSocial: (settings: SocialSettings) => void;
}) {
  return (
    <div className="content-stack">
      <section className="panel content-panel">
        <div className="panel-heading">
          <div><div className="eyebrow">SEASONAL CAMPAIGN</div><h2>Homepage banners</h2><p className="panel-subtitle">Refresh your seasonal look with a new image or campaign video.</p></div>
          <button className="button button-primary" onClick={onCreateBanner}><Plus size={16} /> Add banner</button>
        </div>
        <div className="banner-grid">
          {banners.map((banner) => (
            <article className="banner-card" key={banner.id}>
              <div className="banner-preview" style={banner.type === 'image' ? { backgroundImage: `linear-gradient(180deg, transparent 38%, rgba(12,18,16,.55)), url("${banner.mediaUrl}")` } : undefined}>
                {banner.type === 'video' ? <div className="video-card-preview"><Play size={22} fill="currentColor" /><span>VIDEO</span></div> : null}
                <div className="banner-card-overlay"><span>{banner.type === 'video' ? 'VIDEO CAMPAIGN' : 'IMAGE CAMPAIGN'}</span><strong>{banner.title}</strong></div>
                <div className="banner-card-actions"><button title="Edit banner" onClick={() => onEditBanner(banner)}><Pencil size={14} /></button><button title="Delete banner" onClick={() => onDeleteBanner(banner)}><Trash2 size={14} /></button></div>
              </div>
              <div className="banner-caption"><span>{banner.subtitle || 'No subtitle added'}</span><span className="banner-position">#{banner.sortOrder}</span></div>
            </article>
          ))}
          {!banners.length ? <EmptyState title="No banners yet" message="Add an image or video to introduce your next season." /> : null}
        </div>
      </section>

      <section className="content-columns">
        <div className="panel content-panel testimonial-panel">
          <div className="panel-heading">
            <div><div className="eyebrow">CUSTOMER LOVE</div><h2>Testimonials</h2></div>
            <button className="button button-secondary button-small" onClick={onCreateTestimonial}><Plus size={15} /> Add</button>
          </div>
          <div className="testimonial-list">
            {testimonials.map((testimonial) => (
              <article className="testimonial-card" key={testimonial.id}>
                <div className="testimonial-rating">{'★'.repeat(Math.max(0, Math.min(5, testimonial.rating)))}<span>{'★'.repeat(5 - Math.max(0, Math.min(5, testimonial.rating)))}</span></div>
                <p>“{testimonial.comment}”</p>
                <div className="testimonial-footer"><div className="avatar customer-avatar">{initials(testimonial.customerName)}</div><div><strong>{testimonial.customerName}</strong><span>{testimonial.location}</span></div><div className="testimonial-actions"><button onClick={() => onEditTestimonial(testimonial)} title="Edit testimonial"><Pencil size={14} /></button><button onClick={() => onDeleteTestimonial(testimonial)} title="Delete testimonial"><Trash2 size={14} /></button></div></div>
              </article>
            ))}
            {!testimonials.length ? <EmptyState title="No testimonials yet" message="Add a customer quote to your storefront." /> : null}
          </div>
        </div>
        <SocialForm social={social} onSave={onSaveSocial} />
      </section>
    </div>
  );
}

function SocialForm({ social, onSave }: { social: SocialSettings | null; onSave: (settings: SocialSettings) => void }) {
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    onSave({
      instagramHandle: String(form.get('instagramHandle') ?? '').trim(),
      instagramUrl: String(form.get('instagramUrl') ?? '').trim(),
      facebookUrl: String(form.get('facebookUrl') ?? '').trim(),
      twitterUrl: String(form.get('twitterUrl') ?? '').trim(),
    });
  }

  return (
    <section className="panel content-panel social-panel">
      <div className="eyebrow">FIND US ELSEWHERE</div>
      <h2>Social links</h2>
      <p className="panel-subtitle">Update the links connected to your storefront.</p>
      <form className="social-form" onSubmit={submit}>
        <label><span><Instagram size={15} /> Instagram handle</span><input name="instagramHandle" defaultValue={social?.instagramHandle ?? ''} placeholder="@twaatelier" required /></label>
        <label><span><Instagram size={15} /> Instagram URL</span><input name="instagramUrl" type="url" defaultValue={social?.instagramUrl ?? ''} placeholder="https://instagram.com/..." required /></label>
        <label><span><Facebook size={15} /> Facebook URL</span><input name="facebookUrl" type="url" defaultValue={social?.facebookUrl ?? ''} placeholder="https://facebook.com/..." /></label>
        <label><span><ArrowUpRight size={15} /> X / Twitter URL</span><input name="twitterUrl" type="url" defaultValue={social?.twitterUrl ?? ''} placeholder="https://x.com/..." /></label>
        <button className="button button-primary social-save" type="submit">Save links <ArrowRight size={15} /></button>
      </form>
    </section>
  );
}

function ProductCell({ product }: { product: Product }) {
  const image = product.images?.[0]?.url;
  return (
    <div className="product-cell">
      <div className="product-thumbnail">{image ? <Image src={image} alt="" width={37} height={42} unoptimized /> : <Boxes size={18} />}</div>
      <div className="product-cell-copy"><strong>{product.name}</strong><span>{product.slug}</span></div>
    </div>
  );
}

function StatusPill({ value }: { value: string }) {
  const normalized = value.toLowerCase().replaceAll(' ', '-');
  return <span className={`status-pill pill-${normalized}`}><span />{formatStatus(value)}</span>;
}

function EmptyState({ title, message }: { title: string; message: string }) {
  return <div className="empty-state"><div className="empty-icon"><ShoppingBag size={20} /></div><strong>{title}</strong><span>{message}</span></div>;
}

function ProductModal({
  product,
  categories,
  onClose,
  onSave,
}: {
  product?: Product;
  categories: Category[];
  onClose: () => void;
  onSave: (payload: Partial<Product>, id?: string) => void;
}) {
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const name = String(form.get('name') ?? '').trim();
    const slug = String(form.get('slug') ?? '').trim();
    const imageUrl = String(form.get('imageUrl') ?? '').trim();
    const payload: Partial<Product> = {
      name,
      slug,
      categoryId: String(form.get('categoryId') ?? ''),
      description: String(form.get('description') ?? '').trim(),
      shortDescription: String(form.get('shortDescription') ?? '').trim(),
      basePrice: Number(form.get('basePrice')),
      discountPercent: Number(form.get('discountPercent') || 0),
      estimatedDeliveryDays: Number(form.get('estimatedDeliveryDays') || 5),
      tags: String(form.get('tags') ?? '').split(',').map((tag) => tag.trim()).filter(Boolean),
      isActive: form.get('isActive') === 'on',
      images: imageUrl ? [{ url: imageUrl, alt: name, sortOrder: 1 }] : [],
      sizes: sizes.map((size) => ({
        size,
        sku: `${slug.toUpperCase().replace(/[^A-Z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60)}-${size}`,
        stock: Math.max(0, Number(form.get(`stock-${size}`) || 0)),
      })),
    };
    onSave(payload, product?.id);
  }

  return (
    <Modal title={product ? 'Edit product' : 'Add a product'} subtitle="Product information and size-level stock." onClose={onClose}>
      <form className="form-grid" onSubmit={submit}>
        <Field label="Product name"><input name="name" defaultValue={product?.name ?? ''} required minLength={2} placeholder="e.g. Linen Summer Kurta" /></Field>
        <Field label="Product slug"><input name="slug" defaultValue={product?.slug ?? ''} required placeholder="linen-summer-kurta" /></Field>
        <Field label="Category">
          <select name="categoryId" defaultValue={product?.categoryId ?? categories[0]?.id ?? ''} required>
            {categories.length ? categories.map((category) => <option value={category.id} key={category.id}>{category.name}</option>) : <option value="" disabled>No categories found</option>}
          </select>
        </Field>
        <div className="form-row">
          <Field label="Price (INR)"><input name="basePrice" type="number" min="1" step="0.01" defaultValue={product?.basePrice ?? ''} required /></Field>
          <Field label="Discount (%)"><input name="discountPercent" type="number" min="0" max="100" step="0.01" defaultValue={product?.discountPercent ?? 0} /></Field>
        </div>
        <Field label="Short description"><input name="shortDescription" defaultValue={product?.shortDescription ?? ''} placeholder="A short line shown in the catalogue" /></Field>
        <Field label="Description"><textarea name="description" rows={3} defaultValue={product?.description ?? ''} required minLength={10} /></Field>
        <Field label="Product image URL"><input name="imageUrl" type="url" defaultValue={product?.images?.[0]?.url ?? ''} placeholder="https://..." /></Field>
        <Field label="Tags (comma separated)"><input name="tags" defaultValue={product?.tags?.join(', ') ?? ''} placeholder="new-arrival, best-seller" /></Field>
        <div className="field-block"><span className="field-label">Available stock by size</span><div className="size-stock-grid">{sizes.map((size) => <label key={size}><span>{size}</span><input name={`stock-${size}`} type="number" min="0" defaultValue={product?.sizes?.find((item) => item.size === size)?.stock ?? 0} /></label>)}</div></div>
        <div className="form-row">
          <Field label="Delivery estimate (days)"><input name="estimatedDeliveryDays" type="number" min="1" defaultValue={product?.estimatedDeliveryDays ?? 5} /></Field>
          <label className="checkbox-field"><input type="checkbox" name="isActive" defaultChecked={product?.isActive ?? true} /><span>Available in store</span></label>
        </div>
        <ModalActions onClose={onClose} submitLabel={product ? 'Save changes' : 'Add product'} />
      </form>
    </Modal>
  );
}

function CustomerModal({
  customer,
  onClose,
  onSave,
}: {
  customer?: Customer;
  onClose: () => void;
  onSave: (payload: Partial<Customer> & { password?: string }, id?: string) => void;
}) {
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const role = String(form.get('role') ?? 'customer') as Customer['role'];
    onSave({
      name: String(form.get('name') ?? '').trim(),
      email: String(form.get('email') ?? '').trim(),
      phone: String(form.get('phone') ?? '').trim(),
      role,
      adminRole: role === 'customer' ? undefined : String(form.get('adminRole') ?? ''),
      ...(customer ? {} : { password: String(form.get('password') ?? '') }),
    }, customer?.id);
  }
  return (
    <Modal title={customer ? 'Edit customer' : 'Add a customer'} subtitle="Customer records are stored in the user database." onClose={onClose}>
      <form className="form-grid" onSubmit={submit}>
        <Field label="Full name"><input name="name" defaultValue={customer?.name ?? ''} required /></Field>
        <Field label="Email address"><input name="email" type="email" defaultValue={customer?.email ?? ''} required /></Field>
        <Field label="Phone number"><input name="phone" type="tel" defaultValue={customer?.phone ?? ''} /></Field>
        {!customer ? <Field label="Temporary password"><input name="password" type="password" required minLength={8} autoComplete="new-password" /></Field> : null}
        <Field label="Account role"><select name="role" defaultValue={customer?.role ?? 'customer'}><option value="customer">Customer</option><option value="staff">Staff</option><option value="admin">Admin</option></select></Field>
        <Field label="Admin permission"><select name="adminRole" defaultValue={customer?.adminRole ?? 'catalog_manager'}><option value="super_admin">Super admin</option><option value="catalog_manager">Catalog manager</option><option value="fulfillment">Fulfillment</option><option value="marketing">Marketing</option></select></Field>
        <ModalActions onClose={onClose} submitLabel={customer ? 'Save customer' : 'Create customer'} />
      </form>
    </Modal>
  );
}

function BannerModal({
  banner,
  onClose,
  onSave,
}: {
  banner?: Banner;
  onClose: () => void;
  onSave: (payload: Partial<Banner>, id?: string) => void;
}) {
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    onSave({
      title: String(form.get('title') ?? '').trim(),
      subtitle: String(form.get('subtitle') ?? '').trim(),
      type: String(form.get('type') ?? 'image') as Banner['type'],
      mediaUrl: String(form.get('mediaUrl') ?? '').trim(),
      thumbnailUrl: String(form.get('thumbnailUrl') ?? '').trim(),
      linkUrl: String(form.get('linkUrl') ?? '').trim(),
      sortOrder: Number(form.get('sortOrder') || 0),
    }, banner?.id);
  }
  return (
    <Modal title={banner ? 'Edit seasonal banner' : 'New seasonal banner'} subtitle="Add an image or video to your storefront homepage." onClose={onClose}>
      <form className="form-grid" onSubmit={submit}>
        <Field label="Campaign title"><input name="title" defaultValue={banner?.title ?? ''} required /></Field>
        <Field label="Subtitle"><input name="subtitle" defaultValue={banner?.subtitle ?? ''} /></Field>
        <Field label="Media type"><select name="type" defaultValue={banner?.type ?? 'video'}><option value="video">Video</option><option value="image">Image</option></select></Field>
        <Field label="Media URL"><input name="mediaUrl" type="url" defaultValue={banner?.mediaUrl ?? ''} required placeholder="https://..." /></Field>
        <Field label="Video thumbnail URL (optional)"><input name="thumbnailUrl" type="url" defaultValue={banner?.thumbnailUrl ?? ''} placeholder="https://..." /></Field>
        <Field label="Destination link"><input name="linkUrl" defaultValue={banner?.linkUrl ?? ''} placeholder="/products?tag=season-top-pick" /></Field>
        <Field label="Display order"><input name="sortOrder" type="number" min="0" defaultValue={banner?.sortOrder ?? 1} /></Field>
        <ModalActions onClose={onClose} submitLabel={banner ? 'Save banner' : 'Add banner'} />
      </form>
    </Modal>
  );
}

function TestimonialModal({
  testimonial,
  onClose,
  onSave,
}: {
  testimonial?: Testimonial;
  onClose: () => void;
  onSave: (payload: Partial<Testimonial>, id?: string) => void;
}) {
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    onSave({
      customerName: String(form.get('customerName') ?? '').trim(),
      location: String(form.get('location') ?? '').trim(),
      rating: Number(form.get('rating')),
      comment: String(form.get('comment') ?? '').trim(),
      avatarUrl: String(form.get('avatarUrl') ?? '').trim(),
    }, testimonial?.id);
  }
  return (
    <Modal title={testimonial ? 'Edit testimonial' : 'Add a testimonial'} subtitle="Share a customer's experience on your storefront." onClose={onClose}>
      <form className="form-grid" onSubmit={submit}>
        <Field label="Customer name"><input name="customerName" defaultValue={testimonial?.customerName ?? ''} required /></Field>
        <Field label="Location"><input name="location" defaultValue={testimonial?.location ?? ''} required placeholder="Mumbai, MH" /></Field>
        <Field label="Rating"><select name="rating" defaultValue={testimonial?.rating ?? 5}>{[5, 4, 3, 2, 1].map((rating) => <option value={rating} key={rating}>{rating} stars</option>)}</select></Field>
        <Field label="Customer quote"><textarea name="comment" rows={4} defaultValue={testimonial?.comment ?? ''} required /></Field>
        <Field label="Avatar image URL (optional)"><input name="avatarUrl" type="url" defaultValue={testimonial?.avatarUrl ?? ''} placeholder="https://..." /></Field>
        <ModalActions onClose={onClose} submitLabel={testimonial ? 'Save testimonial' : 'Add testimonial'} />
      </form>
    </Modal>
  );
}

function TrackingModal({ order, onClose, onSave }: { order: Order; onClose: () => void; onSave: (trackingNumber: string) => void }) {
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    onSave(String(form.get('trackingNumber') ?? '').trim());
  }
  return (
    <Modal title="Shipment tracking" subtitle={`Order #${order.orderNumber}`} onClose={onClose}>
      <form className="form-grid" onSubmit={submit}>
        <Field label="Tracking number"><input name="trackingNumber" defaultValue={order.trackingNumber ?? ''} required minLength={5} /></Field>
        <ModalActions onClose={onClose} submitLabel="Save tracking" />
      </form>
    </Modal>
  );
}

function AdminLogin({ onAuthenticated }: { onAuthenticated: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError('');
    const form = new FormData(event.currentTarget);
    try {
      const response = await fetch('/api/admin/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: String(form.get('username') ?? ''),
          password: String(form.get('password') ?? ''),
        }),
      });
      const result = (await response.json()) as { message?: string; authenticated?: boolean };
      if (!response.ok) throw new Error(result.message || 'Unable to sign in.');
      onAuthenticated();
    } catch (loginError) {
      setError(loginError instanceof Error ? loginError.message : 'Unable to sign in.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="login-page">
      <section className="login-card">
        <div className="login-brand">
          <div className="brand-mark">t.</div>
          <div><strong>TWA ATELIER</strong><span>STORE ADMIN</span></div>
        </div>
        <div className="eyebrow">WELCOME BACK</div>
        <h1>Sign in to your store</h1>
        <p>Use your administrator credentials to manage the storefront.</p>
        {error ? <div className="login-error" role="alert">{error}</div> : null}
        <form className="login-form" onSubmit={submit}>
          <Field label="Admin username"><input name="username" autoComplete="username" required /></Field>
          <Field label="Password"><input name="password" type="password" autoComplete="current-password" required /></Field>
          <button className="button button-primary" type="submit" disabled={busy}>
            {busy ? <LoaderCircle className="spin" size={16} /> : null}
            {busy ? 'Signing in…' : 'Sign in'}
            {!busy ? <ArrowRight size={15} /> : null}
          </button>
        </form>
        <span className="login-footnote">Admin access is configured on the server.</span>
      </section>
    </main>
  );
}

function Modal({ title, subtitle, onClose, children }: { title: string; subtitle: string; onClose: () => void; children: ReactNode }) {
  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section className="modal" role="dialog" aria-modal="true" aria-labelledby="modal-title">
        <div className="modal-heading"><div><h2 id="modal-title">{title}</h2><p>{subtitle}</p></div><button className="icon-button" onClick={onClose} aria-label="Close dialog"><X size={19} /></button></div>
        {children}
      </section>
    </div>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="field-block"><span className="field-label">{label}</span>{children}</label>;
}

function ModalActions({ onClose, submitLabel }: { onClose: () => void; submitLabel: string }) {
  return <div className="modal-actions"><button type="button" className="button button-secondary" onClick={onClose}>Cancel</button><button className="button button-primary" type="submit">{submitLabel}<ArrowRight size={15} /></button></div>;
}
