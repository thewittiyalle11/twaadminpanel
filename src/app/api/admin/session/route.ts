import { NextRequest, NextResponse } from 'next/server';
import {
  adminCookieName,
  createAdminSession,
  hasAdminSession,
  validateAdminCredentials,
} from '@/lib/admin-session';

export const runtime = 'nodejs';

export async function GET(request: NextRequest) {
  return NextResponse.json({ authenticated: hasAdminSession(request) });
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as { username?: string; password?: string };
    if (!validateAdminCredentials(body.username ?? '', body.password ?? '')) {
      return NextResponse.json({ message: 'Incorrect username or password.' }, { status: 401 });
    }

    const session = createAdminSession();
    const response = NextResponse.json({ authenticated: true });
    response.cookies.set(adminCookieName, session.token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'strict',
      path: '/',
      maxAge: session.maxAge,
    });
    return response;
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unable to start an admin session.';
    return NextResponse.json({ message }, { status: 503 });
  }
}

export async function DELETE() {
  const response = NextResponse.json({ authenticated: false });
  response.cookies.set(adminCookieName, '', {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict',
    path: '/',
    maxAge: 0,
  });
  return response;
}
