import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mockGetUser = vi.fn();
const mockInsert = vi.fn();
const mockUpdate = vi.fn();
const mockDelete = vi.fn();
const mockUpload = vi.fn();

vi.mock('@/lib/supabase/server', () => ({
  createServerSupabaseClient: () => ({
    auth: {
      getUser: mockGetUser,
    },
    from: () => ({
      insert: mockInsert,
      update: mockUpdate,
      delete: mockDelete,
      select: () => ({ order: vi.fn() }),
    }),
    storage: {
      from: () => ({
        upload: mockUpload,
        getPublicUrl: () => ({ data: { publicUrl: 'https://example.com/img.jpg' } }),
      }),
    },
  }),
}));

import { GET as getProducts, POST as createProduct } from '@/app/api/admin/products/route';
import {
  DELETE as deleteProduct,
  PATCH as updateProduct,
} from '@/app/api/admin/products/[id]/route';
import { POST as uploadImage } from '@/app/api/admin/upload/route';

const VALID_ID = '11111111-1111-4111-8111-111111111111';

describe('Admin API security enforcement', () => {
  beforeEach(() => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://demo.supabase.co';
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'demo-anon-key-123456';
    process.env.OWNER_EMAIL = 'owner@chennaigadgets.com';
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it('rejects logged-out callers on GET, POST, PATCH, DELETE, and upload with 401', async () => {
    mockGetUser.mockResolvedValue({ data: { user: null }, error: null });

    const getRes = await getProducts();
    expect(getRes.status).toBe(401);

    const postRes = await createProduct(
      new Request('http://localhost/api/admin/products', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Unauthorized Watch',
          price: 199,
          category: 'Watches',
          image_url: '/images/products/silver-digital-watch.jpg',
          in_stock: true,
        }),
      })
    );
    expect(postRes.status).toBe(401);

    const patchRes = await updateProduct(
      new Request(`http://localhost/api/admin/products/${VALID_ID}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Hacked Name',
          price: 1,
          category: 'Watches',
          image_url: '/images/products/silver-digital-watch.jpg',
          in_stock: true,
        }),
      }),
      { params: { id: VALID_ID } }
    );
    expect(patchRes.status).toBe(401);

    const deleteRes = await deleteProduct(
      new Request(`http://localhost/api/admin/products/${VALID_ID}`, {
        method: 'DELETE',
      }),
      { params: { id: VALID_ID } }
    );
    expect(deleteRes.status).toBe(401);

    const fd = new FormData();
    fd.append('file', new Blob(['abc'], { type: 'image/jpeg' }), 'watch.jpg');
    const uploadRes = await uploadImage(
      new Request('http://localhost/api/admin/upload', {
        method: 'POST',
        body: fd,
      })
    );
    expect(uploadRes.status).toBe(401);

    expect(mockInsert).not.toHaveBeenCalled();
    expect(mockUpdate).not.toHaveBeenCalled();
    expect(mockDelete).not.toHaveBeenCalled();
    expect(mockUpload).not.toHaveBeenCalled();
  });

  it('rejects authenticated non-owner users with 403 Forbidden', async () => {
    mockGetUser.mockResolvedValue({
      data: { user: { id: 'u2', email: 'customer@gmail.com' } },
      error: null,
    });

    const postRes = await createProduct(
      new Request('http://localhost/api/admin/products', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Customer Watch',
          price: 199,
          category: 'Watches',
          image_url: '/images/products/silver-digital-watch.jpg',
          in_stock: true,
        }),
      })
    );

    expect(postRes.status).toBe(403);
    expect(mockInsert).not.toHaveBeenCalled();
  });
});
