import { NextResponse } from 'next/server';
import { fetchStoreSettings } from '@/lib/store-data';

export const dynamic = 'force-dynamic';

export async function GET() {
  const settings = await fetchStoreSettings();
  return NextResponse.json({ settings });
}
