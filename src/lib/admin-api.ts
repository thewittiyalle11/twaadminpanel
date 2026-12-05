export type Section = 'overview' | 'products' | 'orders' | 'customers' | 'content';
export type OrderStatus =
  | 'pending'
  | 'confirmed'
  | 'processing'
  | 'shipped'
  | 'delivered'
  | 'cancelled'
  | 'returned';

export interface ProductSizeStock {
  size: string;
  sku: string;
  stock: number;
}

export interface ProductImage {
  id?: string;
  url: string;
  alt: string;
  sortOrder: number;
}

export interface Category {
  id: string;
  name: string;
}

export interface Product {
  id: string;
  slug: string;
  name: string;
  description: string;
  shortDescription?: string;
  categoryId: string;
  basePrice: number;
  discountPercent: number;
  effectivePrice: number;
  estimatedDeliveryDays: number;
  tags: string[];
  sizes: ProductSizeStock[];
  images: ProductImage[];
  isActive: boolean;
}

export type CreateProductInput = Omit<Product, 'id' | 'effectivePrice'>;

export interface Customer {
  id: string;
  name: string;
  email: string;
  phone?: string;
  role: 'customer' | 'admin' | 'staff';
  adminRole?: string;
  isBlocked: boolean;
  createdAt: string;
}

export interface Order {
  id: string;
  orderNumber: string;
  userId: string;
  items: { id: string; name: string; quantity: number; unitPrice: number; size: string }[];
  shippingAddress: { fullName: string; city: string; state: string; phone: string };
  summary: { grandTotal: number; subtotal: number; shippingEstimate?: number };
  status: OrderStatus;
  paymentStatus: 'pending' | 'paid' | 'failed' | 'refunded';
  trackingNumber?: string;
  createdAt: string;
}

export interface Banner {
  id: string;
  title: string;
  subtitle?: string;
  type: 'image' | 'video';
  mediaUrl: string;
  thumbnailUrl?: string;
  linkUrl?: string;
  sortOrder: number;
}

export interface Testimonial {
  id: string;
  customerName: string;
  location: string;
  rating: number;
  comment: string;
  avatarUrl?: string;
}

export interface SocialSettings {
  instagramHandle: string;
  instagramUrl: string;
  facebookUrl?: string;
  twitterUrl?: string;
}

export interface SalesAnalytics {
  ordersToday: number;
  revenueToday: number;
  revenueThisMonth: number;
  totalOrders: number;
  totalRevenue: number;
  lowStockProducts: { id: string; name: string; stock: number }[];
  ordersByStatus: Record<string, number>;
  revenueByCategory: { category: string; revenue: number }[];
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const localPath = path.startsWith('/admin') ? `/api${path}` : `/api/public${path}`;
  const response = await fetch(localPath, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...init?.headers,
    },
  });

  if (!response.ok) {
    let message = `Request failed (${response.status})`;
    try {
      const body = (await response.json()) as { message?: string };
      message = body.message || message;
    } catch {
      // Some API errors do not include a JSON body.
    }
    throw new Error(message);
  }

  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}

function jsonBody(value: unknown): Pick<RequestInit, 'body'> {
  return { body: JSON.stringify(value) };
}

export const adminApi = {
  analytics: () => request<SalesAnalytics>('/admin/analytics/sales'),
  categories: () => request<Category[]>('/categories'),
  products: () => request<Product[]>('/admin/products'),
  createProduct: (input: CreateProductInput) =>
    request<Product>('/admin/products', { method: 'POST', ...jsonBody(input) }),
  updateProduct: (id: string, input: Partial<Product>) =>
    request<Product>(`/admin/products/${id}`, { method: 'PATCH', ...jsonBody(input) }),
  deleteProduct: (id: string) =>
    request<void>(`/admin/products/${id}`, { method: 'DELETE' }),
  orders: () => request<Order[]>('/admin/orders'),
  updateOrder: (id: string, status: OrderStatus) =>
    request<Order>(`/admin/orders/${id}`, { method: 'PATCH', ...jsonBody({ status }) }),
  shipOrder: (id: string, trackingNumber: string) =>
    request<Order>(`/admin/orders/${id}/ship`, {
      method: 'POST',
      ...jsonBody({ trackingNumber }),
    }),
  customers: () => request<Customer[]>('/admin/users'),
  createCustomer: (input: {
    name: string;
    email: string;
    phone?: string;
    password: string;
    role: 'customer' | 'admin' | 'staff';
    adminRole?: string;
  }) => request<Customer>('/admin/users', { method: 'POST', ...jsonBody(input) }),
  updateCustomer: (id: string, input: Partial<Customer>) =>
    request<Customer>(`/admin/users/${id}`, { method: 'PATCH', ...jsonBody(input) }),
  deleteCustomer: (id: string) =>
    request<void>(`/admin/users/${id}`, { method: 'DELETE' }),
  banners: () => request<Banner[]>('/banners'),
  createBanner: (input: Omit<Banner, 'id'>) =>
    request<Banner>('/admin/banners', { method: 'POST', ...jsonBody(input) }),
  updateBanner: (id: string, input: Partial<Banner>) =>
    request<Banner>(`/admin/banners/${id}`, { method: 'PATCH', ...jsonBody(input) }),
  deleteBanner: (id: string) =>
    request<void>(`/admin/banners/${id}`, { method: 'DELETE' }),
  testimonials: () => request<Testimonial[]>('/testimonials'),
  createTestimonial: (input: Omit<Testimonial, 'id'>) =>
    request<Testimonial>('/admin/testimonials', { method: 'POST', ...jsonBody(input) }),
  updateTestimonial: (id: string, input: Partial<Testimonial>) =>
    request<Testimonial>(`/admin/testimonials/${id}`, { method: 'PATCH', ...jsonBody(input) }),
  deleteTestimonial: (id: string) =>
    request<void>(`/admin/testimonials/${id}`, { method: 'DELETE' }),
  socialSettings: () => request<SocialSettings>('/settings/social'),
  updateSocialSettings: (input: SocialSettings) =>
    request<SocialSettings>('/admin/settings/social', {
      method: 'PATCH',
      ...jsonBody(input),
    }),
};
