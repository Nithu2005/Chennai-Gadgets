import { createServerClient, type CookieOptions } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import { getSupabaseEnv } from '@/lib/supabase/env';
import { isOwnerEmail } from '@/lib/auth/owner';

/**
 * Middleware:
 * 1. Refreshes Supabase Auth session cookies on /admin routes.
 * 2. Protects /admin (excluding /admin/login) and /api/admin/* so unauthenticated
 *    or non-owner requests are blocked before reaching page handlers.
 */
export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  const isAdminPage = pathname.startsWith('/admin');
  const isLoginPage = pathname === '/admin/login';
  const isPublicAuthApi =
    pathname === '/api/admin/login' || pathname === '/api/admin/logout';
  const isAdminApi = pathname.startsWith('/api/admin') && !isPublicAuthApi;

  if (!isAdminPage && !isAdminApi) {
    return NextResponse.next();
  }

  const { url, anonKey, isConfigured } = getSupabaseEnv();
  if (!isConfigured) {
    if (isAdminApi) {
      return NextResponse.json(
        { error: 'Unauthorized: authentication service is not configured.' },
        { status: 401 }
      );
    }
    if (isAdminPage && !isLoginPage) {
      return NextResponse.redirect(new URL('/admin/login', request.url));
    }
    return NextResponse.next();
  }

  let response = NextResponse.next({
    request: {
      headers: request.headers,
    },
  });

  const supabase = createServerClient(url, anonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet: { name: string; value: string; options: CookieOptions }[]) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({
          request: {
            headers: request.headers,
          },
        });
        cookiesToSet.forEach(({ name, value, options }) =>
          response.cookies.set(name, value, options)
        );
      },
    },
  });

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const isOwner = Boolean(user && isOwnerEmail(user.email));

  if (isAdminApi) {
    if (!user) {
      return NextResponse.json(
        { error: 'Unauthorized: owner login required.' },
        { status: 401 }
      );
    }
    if (!isOwner) {
      return NextResponse.json(
        { error: 'Forbidden: only the store owner can perform this action.' },
        { status: 403 }
      );
    }
    return response;
  }

  if (isAdminPage && !isLoginPage && !isOwner) {
    return NextResponse.redirect(new URL('/admin/login', request.url));
  }

  if (isLoginPage && isOwner) {
    return NextResponse.redirect(new URL('/admin', request.url));
  }

  return response;
}

export const config = {
  matcher: ['/admin/:path*', '/api/admin/:path*'],
};
