import { NextResponse } from 'next/server';
import { requireOwnerSession } from '@/lib/auth/owner';
import { updateAdminOrderById } from '@/lib/orders/admin';
import { revalidateStorefrontPages } from '@/lib/revalidate-store';
import {
  deleteReviewStoragePhotos,
  parseReviewPhotoUrls,
  recomputeProductRating,
  serializeReviewPhotoUrls,
} from '@/lib/reviews/photos';
import { createServiceRoleClient } from '@/lib/supabase/server';

/**
 * Protected admin operations endpoint for Orders, Customers, Reviews,
 * Hero Banners, Coupons, Pincodes, and Store Settings.
 * Protected by BOTH middleware AND requireOwnerSession() + Postgres RLS.
 */
export async function POST(request: Request) {
  const auth = await requireOwnerSession();
  if (!auth.ok) return auth.response;

  let body: { action?: unknown; payload?: Record<string, unknown> };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request.' }, { status: 400 });
  }

  const action = typeof body.action === 'string' ? body.action : '';
  const payload = body.payload ?? {};
  const db = auth.supabase;

  try {
    switch (action) {
      case 'updateOrderStatus': {
        const id = String(payload.id ?? '');
        if (!id) {
          return NextResponse.json({ error: 'Invalid order ID.' }, { status: 400 });
        }
        const service = createServiceRoleClient() ?? db;
        const result = await updateAdminOrderById(service, id, {
          order_status: payload.order_status,
          courier_name: payload.courier_name,
          tracking_number: payload.tracking_number,
          payment_status: payload.payment_status,
          owner_notes: payload.owner_notes,
          mark_seen: payload.mark_seen,
        });
        if (!result.ok) {
          return NextResponse.json({ error: result.error }, { status: result.status });
        }
        return NextResponse.json({ order: result.order, events: result.events });
      }

      case 'toggleReviewApproval': {
        const id = String(payload.id ?? '');
        const is_approved = Boolean(payload.is_approved);
        const { data, error } = await db
          .from('reviews')
          .update({ is_approved })
          .eq('id', id)
          .select('*')
          .single();
        if (error) return NextResponse.json({ error: error.message }, { status: 400 });

        if (data?.product_id) {
          await recomputeProductRating(db, data.product_id);
          revalidateStorefrontPages([data.product_id]);
        }

        return NextResponse.json({ review: data });
      }

      case 'updateReview': {
        const service = createServiceRoleClient() ?? db;
        const id = String(payload.id ?? '');
        const customer_name =
          typeof payload.customer_name === 'string'
            ? payload.customer_name.trim()
            : '';
        const comment =
          typeof payload.comment === 'string' ? payload.comment.trim() : '';
        const rating = Number(payload.rating ?? 5);
        const is_approved =
          typeof payload.is_approved === 'boolean' ? payload.is_approved : true;

        if (!id || customer_name.length < 2 || comment.length < 3) {
          return NextResponse.json(
            { error: 'Reviewer name and comment are required.' },
            { status: 400 }
          );
        }
        if (!Number.isFinite(rating) || rating < 1 || rating > 5) {
          return NextResponse.json(
            { error: 'Rating must be between 1 and 5.' },
            { status: 400 }
          );
        }

        const { data: existingReview } = await service
          .from('reviews')
          .select('id, product_id, photo_url')
          .eq('id', id)
          .maybeSingle();

        const nextSerializedPhotos = serializeReviewPhotoUrls(
          Array.isArray(payload.photo_urls)
            ? payload.photo_urls
            : payload.photo_url ?? existingReview?.photo_url ?? ''
        );

        const { data, error } = await service
          .from('reviews')
          .update({
            customer_name,
            rating: Math.round(rating),
            comment,
            photo_url: nextSerializedPhotos,
            is_approved,
          })
          .eq('id', id)
          .select('*')
          .single();

        if (error) {
          return NextResponse.json({ error: error.message }, { status: 400 });
        }

        if (existingReview) {
          const oldPhotos = parseReviewPhotoUrls(existingReview.photo_url);
          const nextPhotos = new Set(parseReviewPhotoUrls(nextSerializedPhotos));
          const removedPhotos = oldPhotos.filter((u) => !nextPhotos.has(u));
          if (removedPhotos.length > 0) {
            await deleteReviewStoragePhotos(service, removedPhotos);
          }
        }

        if (data?.product_id) {
          await recomputeProductRating(service, data.product_id);
          revalidateStorefrontPages([data.product_id]);
        }

        return NextResponse.json({ review: data });
      }

      case 'deleteReview': {
        const id = String(payload.id ?? '');
        const service = createServiceRoleClient() ?? db;
        const { data: existingReview } = await service
          .from('reviews')
          .select('id, product_id, photo_url')
          .eq('id', id)
          .maybeSingle();

        const { error } = await service.from('reviews').delete().eq('id', id);
        if (error) return NextResponse.json({ error: error.message }, { status: 400 });

        if (existingReview) {
          await deleteReviewStoragePhotos(service, existingReview.photo_url);
          if (existingReview.product_id) {
            await recomputeProductRating(service, existingReview.product_id);
            revalidateStorefrontPages([existingReview.product_id]);
          }
        }

        return NextResponse.json({ ok: true });
      }

      case 'saveBanner': {
        const id = typeof payload.id === 'string' && payload.id ? payload.id : null;
        if (!id) {
          const { count } = await db
            .from('hero_banners')
            .select('*', { count: 'exact', head: true });
          if ((count ?? 0) >= 6) {
            return NextResponse.json(
              { error: 'Maximum 6 hero banner slides allowed.' },
              { status: 400 }
            );
          }
        }
        const row = {
          title: String(payload.title ?? '').trim(),
          subtitle: String(payload.subtitle ?? '').trim(),
          cta_text: String(payload.cta_text ?? 'Shop Now').trim(),
          cta_href: String(payload.cta_href ?? '#new-arrivals').trim(),
          image_url: String(payload.image_url ?? '').trim(),
          image_mobile_square: String(payload.image_mobile_square ?? '').trim(),
          image_desktop: String(payload.image_desktop ?? '').trim(),
          desktop_auto_generated: Boolean(payload.desktop_auto_generated),
          object_position:
            typeof payload.object_position === 'string' && payload.object_position.trim()
              ? payload.object_position.trim()
              : '50% 45%',
          bg_gradient:
            typeof payload.bg_gradient === 'string' && payload.bg_gradient.trim()
              ? payload.bg_gradient.trim()
              : 'cover',
          sort_order: Number(payload.sort_order) || 0,
          is_active: typeof payload.is_active === 'boolean' ? payload.is_active : true,
        };
        if (!row.title || !row.image_url) {
          return NextResponse.json({ error: 'Title and mobile image URL are required.' }, { status: 400 });
        }
        const query = id
          ? db.from('hero_banners').update(row).eq('id', id).select('*').single()
          : db.from('hero_banners').insert(row).select('*').single();
        const { data, error } = await query;
        if (error) return NextResponse.json({ error: error.message }, { status: 400 });
        revalidateStorefrontPages();
        return NextResponse.json({ banner: data });
      }

      case 'reorderBanners': {
        const orderedIds = Array.isArray(payload.orderedIds)
          ? payload.orderedIds.filter((x): x is string => typeof x === 'string')
          : [];
        for (let i = 0; i < orderedIds.length; i++) {
          await db
            .from('hero_banners')
            .update({ sort_order: i + 1 })
            .eq('id', orderedIds[i]);
        }
        revalidateStorefrontPages();
        return NextResponse.json({ ok: true });
      }

      case 'deleteBanner': {
        const id = String(payload.id ?? '');
        const { error } = await db.from('hero_banners').delete().eq('id', id);
        if (error) return NextResponse.json({ error: error.message }, { status: 400 });
        revalidateStorefrontPages();
        return NextResponse.json({ ok: true });
      }

      case 'saveCoupon': {
        const code = String(payload.code ?? '').trim().toUpperCase();
        const discount_type = payload.discount_type === 'flat' ? 'flat' : 'percent';
        const discount_value = Math.max(1, Math.round(Number(payload.discount_value) || 0));
        const min_order = Math.max(0, Math.round(Number(payload.min_order) || 0));
        const max_discount = payload.max_discount ? Math.round(Number(payload.max_discount)) : null;
        const is_active = typeof payload.is_active === 'boolean' ? payload.is_active : true;
        if (!code || discount_value <= 0) {
          return NextResponse.json({ error: 'Coupon code and value are required.' }, { status: 400 });
        }
        const { data, error } = await db
          .from('coupons')
          .upsert(
            { code, discount_type, discount_value, min_order, max_discount, is_active },
            { onConflict: 'code' }
          )
          .select('*')
          .single();
        if (error) return NextResponse.json({ error: error.message }, { status: 400 });
        return NextResponse.json({ coupon: data });
      }

      case 'deleteCoupon': {
        const id = String(payload.id ?? '');
        const { error } = await db.from('coupons').delete().eq('id', id);
        if (error) return NextResponse.json({ error: error.message }, { status: 400 });
        return NextResponse.json({ ok: true });
      }

      case 'savePincode': {
        const pincode = String(payload.pincode ?? '').trim();
        if (!/^[0-9]{6}$/.test(pincode)) {
          return NextResponse.json({ error: 'Valid 6-digit pincode required.' }, { status: 400 });
        }
        const { data, error } = await db
          .from('serviceable_pincodes')
          .upsert(
            {
              pincode,
              city: String(payload.city ?? '').trim(),
              state: String(payload.state ?? '').trim(),
              delivery_days: Math.max(1, Math.round(Number(payload.delivery_days) || 3)),
              cod_available: Boolean(payload.cod_available),
              is_active: true,
            },
            { onConflict: 'pincode' }
          )
          .select('*')
          .single();
        if (error) return NextResponse.json({ error: error.message }, { status: 400 });
        return NextResponse.json({ pincode: data });
      }

      case 'deletePincode': {
        const pincode = String(payload.pincode ?? '');
        const { error } = await db
          .from('serviceable_pincodes')
          .delete()
          .eq('pincode', pincode);
        if (error) return NextResponse.json({ error: error.message }, { status: 400 });
        return NextResponse.json({ ok: true });
      }

      case 'saveSettings': {
        const settingsPayload: Record<string, unknown> = {
          id: 1,
          announcements: Array.isArray(payload.announcements)
            ? payload.announcements
            : [],
          prepaid_discount_percent: Math.max(
            0,
            Math.min(90, Math.round(Number(payload.prepaid_discount_percent) || 0))
          ),
          prepaid_eligible_categories: Array.isArray(
            payload.prepaid_eligible_categories
          )
            ? payload.prepaid_eligible_categories
            : [],
          prepaid_max_discount: payload.prepaid_max_discount
            ? Math.round(Number(payload.prepaid_max_discount))
            : null,
          shipping_charge: Math.max(
            0,
            Math.round(Number(payload.shipping_charge) || 0)
          ),
          free_shipping_limit: Math.max(
            0,
            Math.round(Number(payload.free_shipping_limit) || 0)
          ),
          online_payment_enabled:
            typeof payload.online_payment_enabled === 'boolean'
              ? payload.online_payment_enabled
              : true,
          cod_enabled:
            typeof payload.cod_enabled === 'boolean'
              ? payload.cod_enabled
              : true,
          cod_max_order_value:
            payload.cod_max_order_value === '' ||
            payload.cod_max_order_value === null ||
            payload.cod_max_order_value === undefined
              ? null
              : Math.max(0, Math.round(Number(payload.cod_max_order_value) || 0)),
          whatsapp_number: String(payload.whatsapp_number ?? '7305142434').trim(),
          shop_address: String(payload.shop_address ?? '').trim(),
          support_email: String(payload.support_email ?? '').trim(),
          category_images: payload.category_images ?? {},
          policies: payload.policies ?? {},
          notification_settings: payload.notification_settings ?? undefined,
          post_purchase_coupon_settings:
            payload.post_purchase_coupon_settings ?? undefined,
          updated_at: new Date().toISOString(),
        };

        let { data, error } = await db
          .from('store_settings')
          .upsert(settingsPayload, { onConflict: 'id' })
          .select('*')
          .single();

        // Fallback gracefully if migration_v4 optional columns haven't been added yet
        if (error && /column|schema cache/i.test(error.message || '')) {
          delete settingsPayload.online_payment_enabled;
          const retry = await db
            .from('store_settings')
            .upsert(settingsPayload, { onConflict: 'id' })
            .select('*')
            .single();
          data = retry.data;
          error = retry.error;
        }

        if (error) return NextResponse.json({ error: error.message }, { status: 400 });
        revalidateStorefrontPages();
        return NextResponse.json({ settings: data });
      }

      default:
        return NextResponse.json({ error: 'Unknown admin action.' }, { status: 400 });
    }
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Admin operation failed.' },
      { status: 500 }
    );
  }
}
