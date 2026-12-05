import 'server-only';
import bcrypt from 'bcryptjs';
import { randomUUID } from 'node:crypto';
import type { PoolConnection, ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import { getDatabase } from '@/lib/db';

type SqlValue = string | number | boolean | null;

export class AdminApiError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
    this.name = 'AdminApiError';
  }
}

interface ProductRow extends RowDataPacket {
  id: string;
  slug: string;
  name: string;
  description: string;
  shortDescription: string | null;
  videoUrl: string | null;
  categoryId: string;
  basePrice: string | number;
  discountPercent: string | number;
  estimatedDeliveryDays: number;
  isActive: number | boolean;
  tags: unknown;
  customizationOptions: unknown;
  createdAt: Date | string;
  updatedAt: Date | string;
}

interface ImageRow extends RowDataPacket {
  id: string;
  productId: string;
  url: string;
  alt: string | null;
  sortOrder: number;
}

interface SizeRow extends RowDataPacket {
  productId: string;
  size: string;
  sku: string;
  stock: number;
}

interface UserRow extends RowDataPacket {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  role: string;
  adminRole: string | null;
  isBlocked: number | boolean;
  createdAt: Date | string;
}

interface BannerRow extends RowDataPacket {
  id: string;
  title: string;
  subtitle: string | null;
  type: 'image' | 'video';
  mediaUrl: string;
  thumbnailUrl: string | null;
  linkUrl: string | null;
  sortOrder: number;
}

interface TestimonialRow extends RowDataPacket {
  id: string;
  customerName: string;
  location: string;
  rating: number;
  comment: string;
  avatarUrl: string | null;
}

interface SocialRow extends RowDataPacket {
  instagramHandle: string;
  instagramUrl: string;
  facebookUrl: string | null;
  twitterUrl: string | null;
}

interface OrderRow extends RowDataPacket {
  id: string;
  orderNumber: string;
  userId: string;
  status: string;
  paymentStatus: string;
  trackingNumber: string | null;
  summary: unknown;
  createdAt: Date | string;
  customerName: string;
  city: string;
  state: string;
  phone: string;
}

interface OrderItemRow extends RowDataPacket {
  id: string;
  orderId: string;
  productId: string;
  productSlug: string;
  name: string;
  imageUrl: string;
  size: string;
  quantity: number;
  unitPrice: string | number;
  discountPercent: string | number;
}

function decodeJson<T>(value: unknown, fallback: T): T {
  if (value === null || value === undefined) return fallback;
  if (typeof value === 'string') return JSON.parse(value) as T;
  return value as T;
}

function requiredText(value: unknown, name: string, maximum = 512) {
  if (typeof value !== 'string' || value.trim().length === 0 || value.length > maximum) {
    throw new AdminApiError(`${name} is required and must be at most ${maximum} characters.`, 400);
  }
  return value.trim();
}

function optionalText(value: unknown, maximum = 1024) {
  if (value === undefined || value === null || value === '') return null;
  if (typeof value !== 'string' || value.length > maximum) {
    throw new AdminApiError(`Text fields must be at most ${maximum} characters.`, 400);
  }
  return value.trim();
}

function validEnum(value: unknown, values: readonly string[], label: string) {
  if (typeof value !== 'string' || !values.includes(value)) {
    throw new AdminApiError(`${label} is invalid.`, 400);
  }
  return value;
}

function jsonValue(value: unknown, fallback: unknown) {
  return JSON.stringify(value ?? fallback);
}

function effectivePrice(basePrice: number, discountPercent: number) {
  return Math.round(basePrice * (1 - discountPercent / 100) * 100) / 100;
}

function placeholders(count: number) {
  return Array.from({ length: count }, () => '?').join(', ');
}

export async function listCategories() {
  const [rows] = await getDatabase().execute<(RowDataPacket & { id: string; name: string })[]>(
    'SELECT id, name FROM categories ORDER BY sort_order, name'
  );
  return rows;
}

export async function listProducts() {
  const db = getDatabase();
  const [rows] = await db.execute<ProductRow[]>(
    `SELECT id, slug, name, description, short_description AS shortDescription,
       video_url AS videoUrl, category_id AS categoryId, base_price AS basePrice,
       discount_percent AS discountPercent, estimated_delivery_days AS estimatedDeliveryDays,
       is_active AS isActive, tags, customization_options AS customizationOptions,
       created_at AS createdAt, updated_at AS updatedAt
     FROM products ORDER BY updated_at DESC`
  );
  if (!rows.length) return [];

  const ids = rows.map((row) => row.id);
  const [images] = await db.execute<ImageRow[]>(
    `SELECT id, product_id AS productId, url, alt, sort_order AS sortOrder
     FROM product_images WHERE product_id IN (${placeholders(ids.length)}) ORDER BY sort_order`,
    ids
  );
  const [sizes] = await db.execute<SizeRow[]>(
    `SELECT product_id AS productId, size, sku, stock
     FROM product_sizes WHERE product_id IN (${placeholders(ids.length)}) ORDER BY size`,
    ids
  );
  const imagesByProduct = new Map<string, ImageRow[]>();
  const sizesByProduct = new Map<string, SizeRow[]>();
  for (const image of images) imagesByProduct.set(image.productId, [...(imagesByProduct.get(image.productId) ?? []), image]);
  for (const size of sizes) sizesByProduct.set(size.productId, [...(sizesByProduct.get(size.productId) ?? []), size]);

  return rows.map((row) => {
    const basePrice = Number(row.basePrice);
    const discountPercent = Number(row.discountPercent);
    return {
      id: row.id,
      slug: row.slug,
      name: row.name,
      description: row.description,
      shortDescription: row.shortDescription,
      videoUrl: row.videoUrl,
      categoryId: row.categoryId,
      basePrice,
      discountPercent,
      effectivePrice: effectivePrice(basePrice, discountPercent),
      estimatedDeliveryDays: row.estimatedDeliveryDays,
      isActive: Boolean(row.isActive),
      tags: decodeJson<string[]>(row.tags, []),
      customizationOptions: decodeJson<unknown[]>(row.customizationOptions, []),
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
      images: (imagesByProduct.get(row.id) ?? []).map(({ id, url, alt, sortOrder }) => ({
        id,
        url,
        alt: alt ?? '',
        sortOrder,
      })),
      sizes: (sizesByProduct.get(row.id) ?? []).map(({ size, sku, stock }) => ({ size, sku, stock })),
    };
  });
}

type ProductInput = {
  slug?: unknown;
  name?: unknown;
  description?: unknown;
  shortDescription?: unknown;
  videoUrl?: unknown;
  categoryId?: unknown;
  basePrice?: unknown;
  discountPercent?: unknown;
  estimatedDeliveryDays?: unknown;
  tags?: unknown;
  customizationOptions?: unknown;
  sizes?: unknown;
  images?: unknown;
  isActive?: unknown;
};

function normalizeSizes(value: unknown, slug: string) {
  if (!Array.isArray(value)) return [];
  return value.map((entry) => {
    if (!entry || typeof entry !== 'object') throw new AdminApiError('Invalid product size data.', 400);
    const item = entry as Record<string, unknown>;
    const size = validEnum(item.size, ['XS', 'S', 'M', 'L', 'XL', 'XXL'], 'Size');
    const stock = Number(item.stock);
    if (!Number.isInteger(stock) || stock < 0) throw new AdminApiError('Stock must be a non-negative integer.', 400);
    const sku = typeof item.sku === 'string' && item.sku.trim()
      ? item.sku.trim()
      : `${slug.toUpperCase().replace(/[^A-Z0-9]+/g, '-')}-${size}`;
    return { size, stock, sku: requiredText(sku, 'SKU', 80) };
  });
}

function normalizeImages(value: unknown, productName: string) {
  if (!Array.isArray(value)) return [];
  return value.map((entry, index) => {
    if (!entry || typeof entry !== 'object') throw new AdminApiError('Invalid product image data.', 400);
    const item = entry as Record<string, unknown>;
    return {
      url: requiredText(item.url, 'Image URL', 1024),
      alt: optionalText(item.alt, 255) ?? productName,
      sortOrder: Number.isInteger(Number(item.sortOrder)) ? Number(item.sortOrder) : index,
    };
  });
}

async function replaceProductSizes(connection: PoolConnection, productId: string, sizesToSave: ReturnType<typeof normalizeSizes>) {
  await connection.execute('DELETE FROM product_sizes WHERE product_id = ?', [productId]);
  for (const item of sizesToSave) {
    await connection.execute(
      'INSERT INTO product_sizes (id, product_id, size, sku, stock) VALUES (?, ?, ?, ?, ?)',
      [randomUUID(), productId, item.size, item.sku, item.stock]
    );
  }
}

async function replaceProductImages(connection: PoolConnection, productId: string, imagesToSave: ReturnType<typeof normalizeImages>) {
  await connection.execute('DELETE FROM product_images WHERE product_id = ?', [productId]);
  for (const image of imagesToSave) {
    await connection.execute(
      'INSERT INTO product_images (id, product_id, url, alt, sort_order) VALUES (?, ?, ?, ?, ?)',
      [randomUUID(), productId, image.url, image.alt, image.sortOrder]
    );
  }
}

export async function createProduct(input: ProductInput) {
  const slug = requiredText(input.slug, 'Slug', 160);
  const name = requiredText(input.name, 'Product name', 180);
  const description = requiredText(input.description, 'Description', 10000);
  const categoryId = requiredText(input.categoryId, 'Category', 36);
  const basePrice = Number(input.basePrice);
  const discountPercent = Number(input.discountPercent ?? 0);
  const deliveryDays = Number(input.estimatedDeliveryDays ?? 5);
  if (!Number.isFinite(basePrice) || basePrice <= 0) throw new AdminApiError('Price must be greater than zero.', 400);
  if (!Number.isFinite(discountPercent) || discountPercent < 0 || discountPercent > 100) throw new AdminApiError('Discount must be between 0 and 100.', 400);
  if (!Number.isInteger(deliveryDays) || deliveryDays < 1) throw new AdminApiError('Delivery days must be a positive integer.', 400);
  const sizesToSave = normalizeSizes(input.sizes, slug);
  const imagesToSave = normalizeImages(input.images, name);
  const id = randomUUID();
  const connection = await getDatabase().getConnection();

  try {
    await connection.beginTransaction();
    await connection.execute(
      `INSERT INTO products
       (id, slug, category_id, name, description, short_description, video_url, base_price,
        discount_percent, estimated_delivery_days, is_active, tags, customization_options)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        slug,
        categoryId,
        name,
        description,
        optionalText(input.shortDescription),
        optionalText(input.videoUrl),
        basePrice,
        discountPercent,
        deliveryDays,
        input.isActive === undefined ? true : Boolean(input.isActive),
        jsonValue(input.tags, []),
        jsonValue(input.customizationOptions, []),
      ]
    );
    await replaceProductSizes(connection, id, sizesToSave);
    await replaceProductImages(connection, id, imagesToSave);
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
  return (await listProducts()).find((product) => product.id === id);
}

export async function updateProduct(id: string, input: ProductInput) {
  const [existingRows] = await getDatabase().execute<ProductRow[]>(
    `SELECT id, slug, name, description, short_description AS shortDescription,
       video_url AS videoUrl, category_id AS categoryId, base_price AS basePrice,
       discount_percent AS discountPercent, estimated_delivery_days AS estimatedDeliveryDays,
       is_active AS isActive, tags, customization_options AS customizationOptions,
       created_at AS createdAt, updated_at AS updatedAt
     FROM products WHERE id = ?`,
    [id]
  );
  const existing = existingRows[0];
  if (!existing) throw new AdminApiError('Product not found.', 404);

  const assignments: string[] = [];
  const values: SqlValue[] = [];
  const add = (column: string, value: SqlValue) => {
    assignments.push(`${column} = ?`);
    values.push(value);
  };
  if (input.slug !== undefined) add('slug', requiredText(input.slug, 'Slug', 160));
  if (input.name !== undefined) add('name', requiredText(input.name, 'Product name', 180));
  if (input.description !== undefined) add('description', requiredText(input.description, 'Description', 10000));
  if (input.shortDescription !== undefined) add('short_description', optionalText(input.shortDescription));
  if (input.videoUrl !== undefined) add('video_url', optionalText(input.videoUrl));
  if (input.categoryId !== undefined) add('category_id', requiredText(input.categoryId, 'Category', 36));
  if (input.basePrice !== undefined) {
    const price = Number(input.basePrice);
    if (!Number.isFinite(price) || price <= 0) throw new AdminApiError('Price must be greater than zero.', 400);
    add('base_price', price);
  }
  if (input.discountPercent !== undefined) {
    const discount = Number(input.discountPercent);
    if (!Number.isFinite(discount) || discount < 0 || discount > 100) throw new AdminApiError('Discount must be between 0 and 100.', 400);
    add('discount_percent', discount);
  }
  if (input.estimatedDeliveryDays !== undefined) {
    const days = Number(input.estimatedDeliveryDays);
    if (!Number.isInteger(days) || days < 1) throw new AdminApiError('Delivery days must be a positive integer.', 400);
    add('estimated_delivery_days', days);
  }
  if (input.isActive !== undefined) add('is_active', Boolean(input.isActive));
  if (input.tags !== undefined) add('tags', jsonValue(input.tags, []));
  if (input.customizationOptions !== undefined) add('customization_options', jsonValue(input.customizationOptions, []));

  const connection = await getDatabase().getConnection();
  try {
    await connection.beginTransaction();
    if (assignments.length) {
      values.push(id);
      await connection.execute(`UPDATE products SET ${assignments.join(', ')} WHERE id = ?`, values);
    }
    if (input.sizes !== undefined) {
      await replaceProductSizes(connection, id, normalizeSizes(input.sizes, String(input.slug ?? existing.slug)));
    }
    if (input.images !== undefined) {
      await replaceProductImages(connection, id, normalizeImages(input.images, String(input.name ?? existing.name)));
    }
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
  return (await listProducts()).find((product) => product.id === id);
}

export async function deleteProduct(id: string) {
  const [result] = await getDatabase().execute<ResultSetHeader>('DELETE FROM products WHERE id = ?', [id]);
  if (!result.affectedRows) throw new AdminApiError('Product not found.', 404);
}

export async function listCustomers() {
  const [rows] = await getDatabase().execute<UserRow[]>(
    `SELECT id, name, email, phone, role, admin_role AS adminRole,
       is_blocked AS isBlocked, created_at AS createdAt
     FROM users ORDER BY created_at DESC`
  );
  return rows.map((row) => ({ ...row, isBlocked: Boolean(row.isBlocked) }));
}

type CustomerInput = {
  name?: unknown;
  email?: unknown;
  phone?: unknown;
  password?: unknown;
  role?: unknown;
  adminRole?: unknown;
  isBlocked?: unknown;
};

export async function createCustomer(input: CustomerInput) {
  const name = requiredText(input.name, 'Name', 120);
  const email = requiredText(input.email, 'Email', 255);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new AdminApiError('Enter a valid email address.', 400);
  const password = requiredText(input.password, 'Password', 255);
  if (password.length < 8) throw new AdminApiError('Password must be at least 8 characters.', 400);
  const role = validEnum(input.role ?? 'customer', ['customer', 'admin', 'staff'], 'Role');
  const adminRole = role === 'customer'
    ? null
    : validEnum(input.adminRole ?? 'catalog_manager', ['super_admin', 'catalog_manager', 'fulfillment', 'marketing'], 'Admin permission');
  const passwordHash = await bcrypt.hash(password, 12);
  const id = randomUUID();
  await getDatabase().execute(
    `INSERT INTO users (id, name, email, password_hash, phone, role, admin_role, is_blocked)
     VALUES (?, ?, ?, ?, ?, ?, ?, FALSE)`,
    [id, name, email, passwordHash, optionalText(input.phone, 32), role, adminRole]
  );
  return (await listCustomers()).find((customer) => customer.id === id);
}

export async function updateCustomer(id: string, input: CustomerInput) {
  const assignments: string[] = [];
  const values: SqlValue[] = [];
  const add = (column: string, value: SqlValue) => {
    assignments.push(`${column} = ?`);
    values.push(value);
  };
  if (input.name !== undefined) add('name', requiredText(input.name, 'Name', 120));
  if (input.email !== undefined) {
    const email = requiredText(input.email, 'Email', 255);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new AdminApiError('Enter a valid email address.', 400);
    add('email', email);
  }
  if (input.phone !== undefined) add('phone', optionalText(input.phone, 32));
  if (input.role !== undefined) {
    const role = validEnum(input.role, ['customer', 'admin', 'staff'], 'Role');
    add('role', role);
    add('admin_role', role === 'customer' ? null : validEnum(input.adminRole ?? 'catalog_manager', ['super_admin', 'catalog_manager', 'fulfillment', 'marketing'], 'Admin permission'));
  } else if (input.adminRole !== undefined) {
    add('admin_role', validEnum(input.adminRole, ['super_admin', 'catalog_manager', 'fulfillment', 'marketing'], 'Admin permission'));
  }
  if (input.isBlocked !== undefined) add('is_blocked', Boolean(input.isBlocked));
  if (!assignments.length) throw new AdminApiError('No customer fields were supplied.', 400);
  values.push(id);
  const [result] = await getDatabase().execute<ResultSetHeader>(
    `UPDATE users SET ${assignments.join(', ')} WHERE id = ?`,
    values
  );
  if (!result.affectedRows) throw new AdminApiError('Customer not found.', 404);
  return (await listCustomers()).find((customer) => customer.id === id);
}

export async function deleteCustomer(id: string) {
  const [result] = await getDatabase().execute<ResultSetHeader>('DELETE FROM users WHERE id = ?', [id]);
  if (!result.affectedRows) throw new AdminApiError('Customer not found.', 404);
}

export async function listBanners() {
  const [rows] = await getDatabase().execute<BannerRow[]>(
    `SELECT id, title, subtitle, type, media_url AS mediaUrl,
       thumbnail_url AS thumbnailUrl, link_url AS linkUrl, sort_order AS sortOrder
     FROM banners ORDER BY sort_order, created_at DESC`
  );
  return rows;
}

type BannerInput = {
  title?: unknown;
  subtitle?: unknown;
  type?: unknown;
  mediaUrl?: unknown;
  thumbnailUrl?: unknown;
  linkUrl?: unknown;
  sortOrder?: unknown;
};

function normalizeBanner(input: BannerInput) {
  const sortOrder = Number(input.sortOrder ?? 0);
  if (!Number.isInteger(sortOrder) || sortOrder < 0) throw new AdminApiError('Display order must be a non-negative integer.', 400);
  return {
    title: requiredText(input.title, 'Title', 220),
    subtitle: optionalText(input.subtitle, 512),
    type: validEnum(input.type ?? 'image', ['image', 'video'], 'Media type'),
    mediaUrl: requiredText(input.mediaUrl, 'Media URL', 1024),
    thumbnailUrl: optionalText(input.thumbnailUrl),
    linkUrl: optionalText(input.linkUrl),
    sortOrder,
  };
}

export async function createBanner(input: BannerInput) {
  const banner = normalizeBanner(input);
  const id = randomUUID();
  await getDatabase().execute(
    `INSERT INTO banners (id, title, subtitle, type, media_url, thumbnail_url, link_url, sort_order)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [id, banner.title, banner.subtitle, banner.type, banner.mediaUrl, banner.thumbnailUrl, banner.linkUrl, banner.sortOrder]
  );
  return (await listBanners()).find((item) => item.id === id);
}

export async function updateBanner(id: string, input: BannerInput) {
  const banner = normalizeBanner(input);
  const [result] = await getDatabase().execute<ResultSetHeader>(
    `UPDATE banners SET title = ?, subtitle = ?, type = ?, media_url = ?,
       thumbnail_url = ?, link_url = ?, sort_order = ? WHERE id = ?`,
    [banner.title, banner.subtitle, banner.type, banner.mediaUrl, banner.thumbnailUrl, banner.linkUrl, banner.sortOrder, id]
  );
  if (!result.affectedRows) throw new AdminApiError('Banner not found.', 404);
  return (await listBanners()).find((item) => item.id === id);
}

export async function deleteBanner(id: string) {
  const [result] = await getDatabase().execute<ResultSetHeader>('DELETE FROM banners WHERE id = ?', [id]);
  if (!result.affectedRows) throw new AdminApiError('Banner not found.', 404);
}

export async function listTestimonials() {
  const [rows] = await getDatabase().execute<TestimonialRow[]>(
    `SELECT id, customer_name AS customerName, location, rating, comment, avatar_url AS avatarUrl
     FROM testimonials ORDER BY created_at DESC`
  );
  return rows;
}

type TestimonialInput = {
  customerName?: unknown;
  location?: unknown;
  rating?: unknown;
  comment?: unknown;
  avatarUrl?: unknown;
};

function normalizeTestimonial(input: TestimonialInput) {
  const rating = Number(input.rating ?? 5);
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) throw new AdminApiError('Rating must be between 1 and 5.', 400);
  return {
    customerName: requiredText(input.customerName, 'Customer name', 140),
    location: requiredText(input.location, 'Location', 140),
    rating,
    comment: requiredText(input.comment, 'Comment', 10000),
    avatarUrl: optionalText(input.avatarUrl),
  };
}

export async function createTestimonial(input: TestimonialInput) {
  const testimonial = normalizeTestimonial(input);
  const id = randomUUID();
  await getDatabase().execute(
    `INSERT INTO testimonials (id, customer_name, location, rating, comment, avatar_url)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [id, testimonial.customerName, testimonial.location, testimonial.rating, testimonial.comment, testimonial.avatarUrl]
  );
  return (await listTestimonials()).find((item) => item.id === id);
}

export async function updateTestimonial(id: string, input: TestimonialInput) {
  const testimonial = normalizeTestimonial(input);
  const [result] = await getDatabase().execute<ResultSetHeader>(
    `UPDATE testimonials SET customer_name = ?, location = ?, rating = ?, comment = ?, avatar_url = ?
     WHERE id = ?`,
    [testimonial.customerName, testimonial.location, testimonial.rating, testimonial.comment, testimonial.avatarUrl, id]
  );
  if (!result.affectedRows) throw new AdminApiError('Testimonial not found.', 404);
  return (await listTestimonials()).find((item) => item.id === id);
}

export async function deleteTestimonial(id: string) {
  const [result] = await getDatabase().execute<ResultSetHeader>(
    'DELETE FROM testimonials WHERE id = ?',
    [id]
  );
  if (!result.affectedRows) throw new AdminApiError('Testimonial not found.', 404);
}

export async function getSocialSettings() {
  const [rows] = await getDatabase().execute<SocialRow[]>(
    `SELECT instagram_handle AS instagramHandle, instagram_url AS instagramUrl,
       facebook_url AS facebookUrl, twitter_url AS twitterUrl
     FROM social_settings ORDER BY updated_at DESC LIMIT 1`
  );
  return rows[0] ?? { instagramHandle: '', instagramUrl: '', facebookUrl: null, twitterUrl: null };
}

export async function updateSocialSettings(input: {
  instagramHandle?: unknown;
  instagramUrl?: unknown;
  facebookUrl?: unknown;
  twitterUrl?: unknown;
}) {
  const social = {
    instagramHandle: requiredText(input.instagramHandle, 'Instagram handle', 140),
    instagramUrl: requiredText(input.instagramUrl, 'Instagram URL', 1024),
    facebookUrl: optionalText(input.facebookUrl),
    twitterUrl: optionalText(input.twitterUrl),
  };
  const [rows] = await getDatabase().execute<(RowDataPacket & { id: string })[]>(
    'SELECT id FROM social_settings ORDER BY updated_at DESC LIMIT 1'
  );
  if (rows[0]) {
    await getDatabase().execute(
      `UPDATE social_settings SET instagram_handle = ?, instagram_url = ?,
       facebook_url = ?, twitter_url = ? WHERE id = ?`,
      [social.instagramHandle, social.instagramUrl, social.facebookUrl, social.twitterUrl, rows[0].id]
    );
  } else {
    await getDatabase().execute(
      `INSERT INTO social_settings (id, instagram_handle, instagram_url, facebook_url, twitter_url)
       VALUES (?, ?, ?, ?, ?)`,
      [randomUUID(), social.instagramHandle, social.instagramUrl, social.facebookUrl, social.twitterUrl]
    );
  }
  return social;
}

export async function listOrders() {
  const db = getDatabase();
  const [orders] = await db.execute<OrderRow[]>(
    `SELECT o.id, o.order_number AS orderNumber, o.user_id AS userId, o.status,
       o.payment_status AS paymentStatus, o.tracking_number AS trackingNumber,
       o.summary, o.created_at AS createdAt, a.full_name AS customerName,
       a.city, a.state, a.phone
     FROM orders o
     INNER JOIN addresses a ON a.id = o.shipping_address_id
     ORDER BY o.created_at DESC`
  );
  if (!orders.length) return [];
  const ids = orders.map((order) => order.id);
  const [items] = await db.execute<OrderItemRow[]>(
    `SELECT id, order_id AS orderId, product_id AS productId, product_slug AS productSlug,
       name, image_url AS imageUrl, size, quantity, unit_price AS unitPrice,
       discount_percent AS discountPercent
     FROM order_items WHERE order_id IN (${placeholders(ids.length)})`,
    ids
  );
  const itemsByOrder = new Map<string, OrderItemRow[]>();
  for (const item of items) itemsByOrder.set(item.orderId, [...(itemsByOrder.get(item.orderId) ?? []), item]);
  return orders.map((order) => ({
    id: order.id,
    orderNumber: order.orderNumber,
    userId: order.userId,
    items: (itemsByOrder.get(order.id) ?? []).map((item) => ({
      id: item.id,
      productId: item.productId,
      productSlug: item.productSlug,
      name: item.name,
      imageUrl: item.imageUrl,
      size: item.size,
      quantity: item.quantity,
      unitPrice: Number(item.unitPrice),
      discountPercent: Number(item.discountPercent),
    })),
    shippingAddress: {
      fullName: order.customerName,
      city: order.city,
      state: order.state,
      phone: order.phone,
    },
    summary: decodeJson<Record<string, unknown>>(order.summary, {}),
    status: order.status,
    paymentStatus: order.paymentStatus,
    trackingNumber: order.trackingNumber,
    createdAt: order.createdAt,
  }));
}

const orderStatuses = ['pending', 'confirmed', 'processing', 'shipped', 'delivered', 'cancelled', 'returned'] as const;

export async function updateOrderStatus(id: string, status: unknown) {
  const validStatus = validEnum(status, orderStatuses, 'Order status');
  const [result] = await getDatabase().execute<ResultSetHeader>(
    'UPDATE orders SET status = ? WHERE id = ?',
    [validStatus, id]
  );
  if (!result.affectedRows) throw new AdminApiError('Order not found.', 404);
  return (await listOrders()).find((order) => order.id === id);
}

export async function shipOrder(id: string, trackingNumberValue: unknown) {
  const trackingNumber = requiredText(trackingNumberValue, 'Tracking number', 120);
  const [result] = await getDatabase().execute<ResultSetHeader>(
    "UPDATE orders SET tracking_number = ?, status = 'shipped' WHERE id = ?",
    [trackingNumber, id]
  );
  if (!result.affectedRows) throw new AdminApiError('Order not found.', 404);
  return (await listOrders()).find((order) => order.id === id);
}

export async function getSalesAnalytics() {
  const db = getDatabase();
  const [totals] = await db.execute<(RowDataPacket & {
    ordersToday: number;
    revenueToday: string | number | null;
    revenueThisMonth: string | number | null;
    totalOrders: number;
    totalRevenue: string | number | null;
  })[]>(
    `SELECT
       SUM(DATE(created_at) = UTC_DATE()) AS ordersToday,
       SUM(IF(DATE(created_at) = UTC_DATE(), CAST(JSON_UNQUOTE(JSON_EXTRACT(summary, '$.grandTotal')) AS DECIMAL(12,2)), 0)) AS revenueToday,
       SUM(IF(YEAR(created_at) = YEAR(UTC_DATE()) AND MONTH(created_at) = MONTH(UTC_DATE()), CAST(JSON_UNQUOTE(JSON_EXTRACT(summary, '$.grandTotal')) AS DECIMAL(12,2)), 0)) AS revenueThisMonth,
       COUNT(*) AS totalOrders,
       SUM(CAST(JSON_UNQUOTE(JSON_EXTRACT(summary, '$.grandTotal')) AS DECIMAL(12,2))) AS totalRevenue
     FROM orders WHERE status NOT IN ('cancelled', 'returned')`
  );
  const [lowStockProducts] = await db.execute<(RowDataPacket & { id: string; name: string; stock: number })[]>(
    `SELECT p.id, p.name, COALESCE(SUM(ps.stock), 0) AS stock
     FROM products p LEFT JOIN product_sizes ps ON ps.product_id = p.id
     WHERE p.is_active = TRUE
     GROUP BY p.id, p.name
     HAVING COALESCE(SUM(ps.stock), 0) <= 5
     ORDER BY stock, p.name LIMIT 8`
  );
  const [revenueByCategory] = await db.execute<(RowDataPacket & { category: string; revenue: string | number })[]>(
    `SELECT c.name AS category, SUM(oi.unit_price * oi.quantity) AS revenue
     FROM order_items oi
     INNER JOIN orders o ON o.id = oi.order_id
     INNER JOIN products p ON p.id = oi.product_id
     INNER JOIN categories c ON c.id = p.category_id
     WHERE o.status NOT IN ('cancelled', 'returned')
       AND YEAR(o.created_at) = YEAR(UTC_DATE()) AND MONTH(o.created_at) = MONTH(UTC_DATE())
     GROUP BY c.id, c.name ORDER BY revenue DESC`
  );
  const [orderCounts] = await db.execute<(RowDataPacket & { status: string; count: number })[]>(
    'SELECT status, COUNT(*) AS count FROM orders GROUP BY status'
  );
  const summary = totals[0];
  const ordersByStatus = Object.fromEntries(orderCounts.map((row) => [row.status, Number(row.count)]));
  return {
    ordersToday: Number(summary?.ordersToday ?? 0),
    revenueToday: Number(summary?.revenueToday ?? 0),
    revenueThisMonth: Number(summary?.revenueThisMonth ?? 0),
    totalOrders: Number(summary?.totalOrders ?? 0),
    totalRevenue: Number(summary?.totalRevenue ?? 0),
    lowStockProducts: lowStockProducts.map((product) => ({ ...product, stock: Number(product.stock) })),
    ordersByStatus,
    revenueByCategory: revenueByCategory.map((row) => ({ category: row.category, revenue: Number(row.revenue) })),
  };
}
