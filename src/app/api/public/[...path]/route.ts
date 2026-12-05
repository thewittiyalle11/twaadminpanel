import { NextRequest, NextResponse } from 'next/server';
import {
  getSocialSettings,
  listBanners,
  listCategories,
  listTestimonials,
} from '@/lib/admin-data';
import { getDatabaseError } from '@/lib/db-errors';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const [resource] = new URL(request.url).pathname.split('/').slice(3);
  try {
    switch (resource) {
      case 'categories':
        return NextResponse.json(await listCategories());
      case 'banners':
        return NextResponse.json(await listBanners());
      case 'testimonials':
        return NextResponse.json(await listTestimonials());
      case 'settings':
        if (new URL(request.url).pathname.endsWith('/settings/social')) {
          return NextResponse.json(await getSocialSettings());
        }
        break;
    }
    return NextResponse.json({ message: 'Public endpoint not found.' }, { status: 404 });
  } catch (error) {
    const code = typeof error === 'object' && error !== null && 'code' in error && typeof error.code === 'string'
      ? error.code
      : undefined;
    console.error('Storefront database read failed', { resource, code });
    const connectionError = getDatabaseError(error);
    if (connectionError) {
      return NextResponse.json({ message: connectionError.message }, { status: connectionError.status });
    }
    return NextResponse.json({ message: 'Database request failed. Check the database connection and schema.' }, { status: 500 });
  }
}
