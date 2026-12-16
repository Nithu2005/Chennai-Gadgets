import { NextResponse } from 'next/server';
import {
  fetchPostalPincodeInfo,
  formatEstimatedDeliveryDate,
} from '@/lib/pincodes';
import { createPublicAnonClient } from '@/lib/supabase/server';

export async function GET(
  _request: Request,
  context: { params: { code: string } }
) {
  const pincode = (context.params.code ?? '').trim();
  if (!/^[0-9]{6}$/.test(pincode)) {
    return NextResponse.json(
      { error: 'Please enter a valid 6-digit pincode.' },
      { status: 400 }
    );
  }

  const supabase = createPublicAnonClient();
  if (supabase) {
    try {
      const { data } = await supabase
        .from('serviceable_pincodes')
        .select('*')
        .eq('pincode', pincode)
        .eq('is_active', true)
        .maybeSingle();

      if (data) {
        const deliveryDays = Number(data.delivery_days) || 3;
        return NextResponse.json({
          pincode,
          city: data.city || '',
          state: data.state || '',
          serviceable: true,
          deliveryDays,
          codAvailable: Boolean(data.cod_available),
          estimatedDeliveryDate: formatEstimatedDeliveryDate(deliveryDays),
        });
      }
    } catch {
      // Fall through to postal lookup if table isn't migrated yet
    }
  }

  const postal = await fetchPostalPincodeInfo(pincode);
  if (!postal) {
    return NextResponse.json({
      pincode,
      city: '',
      state: '',
      serviceable: true,
      deliveryDays: 5,
      codAvailable: true,
      estimatedDeliveryDate: formatEstimatedDeliveryDate(5),
    });
  }

  const isChennai = postal.city.toLowerCase().includes('chennai');
  const deliveryDays = isChennai ? 2 : postal.state === 'Tamil Nadu' ? 3 : 5;

  return NextResponse.json({
    pincode,
    city: postal.city,
    state: postal.state,
    serviceable: true,
    deliveryDays,
    codAvailable: true,
    estimatedDeliveryDate: formatEstimatedDeliveryDate(deliveryDays),
  });
}
