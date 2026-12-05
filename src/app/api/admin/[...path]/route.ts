import { NextRequest, NextResponse } from 'next/server';
import {
  AdminApiError,
  createBanner,
  createCustomer,
  createProduct,
  createTestimonial,
  deleteBanner,
  deleteCustomer,
  deleteProduct,
  deleteTestimonial,
  getSalesAnalytics,
  getSocialSettings,
  listBanners,
  listCustomers,
  listOrders,
  listProducts,
  listTestimonials,
  shipOrder,
  updateBanner,
  updateCustomer,
  updateOrderStatus,
  updateProduct,
  updateSocialSettings,
  updateTestimonial,
} from '@/lib/admin-data';
import { hasAdminSession } from '@/lib/admin-session';
import { getDatabaseError } from '@/lib/db-errors';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

async function readBody(request: NextRequest): Promise<Record<string, unknown>> {
  try {
    const body: unknown = await request.json();
    if (typeof body !== 'object' || body === null || Array.isArray(body)) {
      throw new AdminApiError('Request body must be a JSON object.', 400);
    }
    return body as Record<string, unknown>;
  } catch (error) {
    if (error instanceof AdminApiError) throw error;
    throw new AdminApiError('Request body must contain valid JSON.', 400);
  }
}

function dbErrorCode(error: unknown) {
  if (typeof error !== 'object' || error === null || !('code' in error)) return undefined;
  return typeof error.code === 'string' ? error.code : undefined;
}

async function respond(request: NextRequest, method: string) {
  if (!hasAdminSession(request)) {
    return NextResponse.json({ message: 'Admin sign-in is required.' }, { status: 401 });
  }

  const [resource, id, action] = new URL(request.url).pathname.split('/').slice(3);

  try {
    if (method === 'GET') {
      switch (resource) {
        case 'analytics':
          if (id === 'sales') return NextResponse.json(await getSalesAnalytics());
          break;
        case 'products':
          if (!id) return NextResponse.json(await listProducts());
          break;
        case 'orders':
          if (!id) return NextResponse.json(await listOrders());
          break;
        case 'users':
          if (!id) return NextResponse.json(await listCustomers());
          break;
        case 'banners':
          if (!id) return NextResponse.json(await listBanners());
          break;
        case 'testimonials':
          if (!id) return NextResponse.json(await listTestimonials());
          break;
        case 'settings':
          if (id === 'social') return NextResponse.json(await getSocialSettings());
          break;
      }
    }

    if (method === 'POST') {
      const body = await readBody(request);
      if (resource === 'products' && !id) return NextResponse.json(await createProduct(body), { status: 201 });
      if (resource === 'users' && !id) return NextResponse.json(await createCustomer(body), { status: 201 });
      if (resource === 'banners' && !id) return NextResponse.json(await createBanner(body), { status: 201 });
      if (resource === 'testimonials' && !id) return NextResponse.json(await createTestimonial(body), { status: 201 });
      if (resource === 'orders' && id && action === 'ship') {
        return NextResponse.json(await shipOrder(id, body.trackingNumber));
      }
    }

    if (method === 'PATCH') {
      const body = await readBody(request);
      if (resource === 'products' && id) return NextResponse.json(await updateProduct(id, body));
      if (resource === 'users' && id) return NextResponse.json(await updateCustomer(id, body));
      if (resource === 'orders' && id) return NextResponse.json(await updateOrderStatus(id, body.status));
      if (resource === 'banners' && id) return NextResponse.json(await updateBanner(id, body));
      if (resource === 'testimonials' && id) return NextResponse.json(await updateTestimonial(id, body));
      if (resource === 'settings' && id === 'social') return NextResponse.json(await updateSocialSettings(body));
    }

    if (method === 'DELETE') {
      if (resource === 'products' && id) await deleteProduct(id);
      else if (resource === 'users' && id) await deleteCustomer(id);
      else if (resource === 'banners' && id) await deleteBanner(id);
      else if (resource === 'testimonials' && id) await deleteTestimonial(id);
      else return NextResponse.json({ message: 'Admin endpoint not found.' }, { status: 404 });
      return new NextResponse(null, { status: 204 });
    }

    return NextResponse.json({ message: 'Admin endpoint not found.' }, { status: 404 });
  } catch (error) {
    if (error instanceof AdminApiError) {
      return NextResponse.json({ message: error.message }, { status: error.status });
    }
    const code = dbErrorCode(error);
    if (code === 'ER_DUP_ENTRY') {
      return NextResponse.json({ message: 'A record with the same unique value already exists.' }, { status: 409 });
    }
    if (code === 'ER_ROW_IS_REFERENCED_2' || code === 'ER_NO_REFERENCED_ROW_2') {
      return NextResponse.json({ message: 'This record is linked to other store data and cannot be changed or deleted.' }, { status: 409 });
    }
    const connectionError = getDatabaseError(error);
    if (connectionError) {
      return NextResponse.json({ message: connectionError.message }, { status: connectionError.status });
    }
    console.error('Admin database request failed', { resource, method, code });
    const message = error instanceof Error && error.message.startsWith('Database connection is not configured')
      ? error.message
      : 'Database request failed. Check the database connection and schema.';
    return NextResponse.json({ message }, { status: 500 });
  }
}

export const GET = (request: NextRequest) => respond(request, 'GET');
export const POST = (request: NextRequest) => respond(request, 'POST');
export const PATCH = (request: NextRequest) => respond(request, 'PATCH');
export const DELETE = (request: NextRequest) => respond(request, 'DELETE');
