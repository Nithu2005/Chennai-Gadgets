import { NextResponse } from 'next/server';
import type { User } from '@supabase/supabase-js';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { getSupabaseEnv } from '@/lib/supabase/env';

/**
 * Verify that an email matches the configured single store owner account.
 * Fails closed when OWNER_EMAIL is missing or unset.
 */
export function isOwnerEmail(email?: string | null): boolean {
  const configuredOwner = process.env.OWNER_EMAIL?.trim().toLowerCase();
  if (!configuredOwner || !email) {
    return false;
  }
  return email.trim().toLowerCase() === configuredOwner;
}

/**
 * Returns the authenticated owner User for Server Components, or null.
 */
export async function getAuthenticatedOwner(): Promise<User | null> {
  const { isConfigured } = getSupabaseEnv();
  if (!isConfigured) {
    return null;
  }

  try {
    const supabase = createServerSupabaseClient();
    const {
      data: { user },
      error,
    } = await supabase.auth.getUser();

    if (error || !user || !isOwnerEmail(user.email)) {
      return null;
    }
    return user;
  } catch {
    return null;
  }
}

type OwnerSessionResult =
  | {
      ok: true;
      user: User;
      supabase: ReturnType<typeof createServerSupabaseClient>;
    }
  | {
      ok: false;
      response: NextResponse;
    };

/**
 * Server-side guard for all mutating admin API routes.
 * Enforces:
 * 1. Supabase is configured
 * 2. Valid authenticated Supabase Auth session exists (401 otherwise)
 * 3. Session email matches OWNER_EMAIL (403 otherwise)
 */
export async function requireOwnerSession(): Promise<OwnerSessionResult> {
  const { isConfigured } = getSupabaseEnv();
  if (!isConfigured) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: 'Unauthorized: authentication service is not configured.' },
        { status: 401 }
      ),
    };
  }

  const supabase = createServerSupabaseClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: 'Unauthorized: owner login required.' },
        { status: 401 }
      ),
    };
  }

  if (!isOwnerEmail(user.email)) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: 'Forbidden: only the store owner can perform this action.' },
        { status: 403 }
      ),
    };
  }

  return { ok: true, user, supabase };
}
