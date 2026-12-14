'use client';

import React, { useMemo, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertCircle,
  ExternalLink,
  ImagePlus,
  Loader2,
  LogOut,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { StoreLogo } from '@/components/StoreLogo';
import { formatINR } from '@/lib/format';
import { PRODUCT_CATEGORIES, type Product, type ProductCategory } from '@/types/product';

interface AdminDashboardClientProps {
  initialProducts: Product[];
  ownerEmail: string;
}

interface ProductFormState {
  name: string;
  price: string;
  category: ProductCategory;
  description: string;
  image_url: string;
  in_stock: boolean;
}

const EMPTY_FORM: ProductFormState = {
  name: '',
  price: '',
  category: 'Watches',
  description: '',
  image_url: '',
  in_stock: true,
};

export function AdminDashboardClient({
  initialProducts,
  ownerEmail,
}: AdminDashboardClientProps) {
  const router = useRouter();
  const [products, setProducts] = useState<Product[]>(initialProducts);
  const [searchQuery, setSearchQuery] = useState('');
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  // Add / Edit modal state
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [form, setForm] = useState<ProductFormState>(EMPTY_FORM);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);

  // Delete confirmation modal state
  const [deletingProduct, setDeletingProduct] = useState<Product | null>(null);
  const [deleting, setDeleting] = useState(false);

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return products;
    return products.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q)
    );
  }, [products, searchQuery]);

  const openAddModal = () => {
    setEditingProduct(null);
    setForm(EMPTY_FORM);
    setFormError(null);
    setIsFormOpen(true);
  };

  const openEditModal = (product: Product) => {
    setEditingProduct(product);
    setForm({
      name: product.name,
      price: String(product.price),
      category: product.category,
      description: product.description,
      image_url: product.image_url,
      in_stock: product.in_stock,
    });
    setFormError(null);
    setIsFormOpen(true);
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setFormError(null);
    setUploadingImage(true);
    try {
      const fd = new FormData();
      fd.append('file', file);

      const res = await fetch('/api/admin/upload', {
        method: 'POST',
        body: fd,
      });
      const data = await res.json();
      if (!res.ok) {
        setFormError(data.error || 'Image upload failed.');
        return;
      }

      setForm((prev) => ({ ...prev, image_url: data.url }));
    } catch {
      setFormError('Network error while uploading image.');
    } finally {
      setUploadingImage(false);
    }
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!form.image_url.trim()) {
      setFormError('Please upload a product image first.');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        name: form.name.trim(),
        price: Number(form.price),
        category: form.category,
        description: form.description.trim(),
        image_url: form.image_url.trim(),
        in_stock: form.in_stock,
      };

      const endpoint = editingProduct
        ? `/api/admin/products/${editingProduct.id}`
        : '/api/admin/products';
      const method = editingProduct ? 'PATCH' : 'POST';

      const res = await fetch(endpoint, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok) {
        setFormError(data.error || 'Unable to save product.');
        return;
      }

      if (editingProduct) {
        setProducts((prev) =>
          prev.map((item) => (item.id === data.product.id ? data.product : item))
        );
      } else {
        setProducts((prev) => [data.product, ...prev]);
      }

      setIsFormOpen(false);
      router.refresh();
    } catch {
      setFormError('Network error while saving product.');
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingProduct) return;
    setDeleting(true);
    setErrorBanner(null);

    try {
      const res = await fetch(`/api/admin/products/${deletingProduct.id}`, {
        method: 'DELETE',
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorBanner(data.error || 'Failed to delete product.');
        return;
      }

      setProducts((prev) => prev.filter((item) => item.id !== deletingProduct.id));
      setDeletingProduct(null);
      router.refresh();
    } catch {
      setErrorBanner('Network error while deleting product.');
    } finally {
      setDeleting(false);
    }
  };

  const handleSignOut = async () => {
    await fetch('/api/admin/logout', { method: 'POST' });
    router.push('/admin/login');
    router.refresh();
  };

  return (
    <div className="min-h-screen flex flex-col">
      {/* Admin Header */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-30">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 sm:h-20 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <StoreLogo compact />
            <div className="hidden sm:block pl-3 border-l border-slate-200">
              <p className="text-sm font-extrabold text-[#0A2558]">Owner Dashboard</p>
              <p className="text-xs text-slate-500">{ownerEmail}</p>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <Link
              href="/"
              target="_blank"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 text-xs sm:text-sm font-semibold text-[#0A2558] hover:bg-slate-50"
            >
              <span>View Store</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </Link>
            <button
              type="button"
              onClick={handleSignOut}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs sm:text-sm font-semibold text-[#0A2558]"
            >
              <LogOut className="w-4 h-4" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
        {errorBanner && (
          <div
            role="alert"
            className="flex items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
          >
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorBanner}</span>
            </div>
            <button
              type="button"
              onClick={() => setErrorBanner(null)}
              aria-label="Dismiss error"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Toolbar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-extrabold text-[#0A2558]">
              Products ({products.length})
            </h1>
            <p className="text-xs sm:text-sm text-slate-500">
              Add, update, toggle stock status, or delete store products.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <div className="relative flex-1 sm:w-64">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter products..."
                className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-200 bg-white text-sm text-[#0A2558] focus:outline-none focus:ring-2 focus:ring-[#0D5BC6]"
              />
            </div>

            <button
              type="button"
              onClick={openAddModal}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#0D5BC6] hover:bg-[#0A4AA3] text-white text-sm font-bold shadow-xs whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>Add Product</span>
            </button>
          </div>
        </div>

        {/* Product List */}
        {filteredProducts.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center">
            <p className="text-base font-bold text-[#0A2558]">
              {products.length === 0
                ? 'No products added yet'
                : 'No products match your filter'}
            </p>
            <p className="text-sm text-slate-500 mt-1">
              {products.length === 0
                ? 'Click "Add Product" to publish your first gadget.'
                : 'Try clearing the search box.'}
            </p>
          </div>
        ) : (
          <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden shadow-xs">
            <div className="divide-y divide-slate-100">
              {filteredProducts.map((product) => (
                <div
                  key={product.id}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 hover:bg-slate-50/70 transition-colors"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="relative w-16 h-16 rounded-xl overflow-hidden bg-[#F7FAFF] shrink-0 border border-slate-100">
                      <Image
                        src={product.image_url}
                        alt={product.name}
                        fill
                        sizes="64px"
                        className="object-cover"
                      />
                    </div>

                    <div className="min-w-0">
                      <p className="text-sm sm:text-base font-bold text-[#0A2558] truncate">
                        {product.name}
                      </p>
                      <div className="flex items-center gap-2 mt-1 flex-wrap">
                        <span className="text-sm font-extrabold text-[#0D5BC6]">
                          {formatINR(product.price)}
                        </span>
                        <span className="px-2 py-0.5 rounded-full bg-[#EEF4FF] text-[#0A2558] text-[11px] font-semibold">
                          {product.category}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                            product.in_stock
                              ? 'bg-emerald-50 text-emerald-700'
                              : 'bg-red-50 text-red-700'
                          }`}
                        >
                          {product.in_stock ? 'In Stock' : 'Out of Stock'}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                    <button
                      type="button"
                      onClick={() => openEditModal(product)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-[#0A2558]"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      <span>Edit</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeletingProduct(product)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-red-200 bg-red-50 hover:bg-red-100 text-xs font-semibold text-red-700"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Delete</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </main>

      {/* Add / Edit Product Modal */}
      {isFormOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0A2558]/45 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label={editingProduct ? 'Edit Product' : 'Add Product'}
        >
          <div className="w-full max-w-lg max-h-[92vh] overflow-y-auto rounded-2xl bg-white p-5 sm:p-6 shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h2 className="text-lg font-extrabold text-[#0A2558]">
                {editingProduct ? 'Edit Product' : 'Add New Product'}
              </h2>
              <button
                type="button"
                onClick={() => setIsFormOpen(false)}
                aria-label="Close modal"
                className="p-1.5 rounded-full text-slate-500 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {formError && (
              <div
                role="alert"
                className="mt-4 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-medium text-red-700"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{formError}</span>
              </div>
            )}

            <form onSubmit={handleSaveProduct} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-bold text-[#0A2558] mb-1">
                  Product Name *
                </label>
                <input
                  type="text"
                  required
                  value={form.name}
                  onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                  placeholder="e.g. Wireless Noise-Cancelling Earbuds"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#0D5BC6]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-[#0A2558] mb-1">
                    Price (INR ₹) *
                  </label>
                  <input
                    type="number"
                    required
                    min={0}
                    step={1}
                    value={form.price}
                    onChange={(e) => setForm((f) => ({ ...f, price: e.target.value }))}
                    placeholder="1999"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#0D5BC6]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#0A2558] mb-1">
                    Category *
                  </label>
                  <select
                    value={form.category}
                    onChange={(e) =>
                      setForm((f) => ({
                        ...f,
                        category: e.target.value as ProductCategory,
                      }))
                    }
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-[#0D5BC6]"
                  >
                    {PRODUCT_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#0A2558] mb-1">
                  Description
                </label>
                <textarea
                  rows={3}
                  value={form.description}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, description: e.target.value }))
                  }
                  placeholder="Key features, specs, warranty, package weight..."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#0D5BC6]"
                />
              </div>

              {/* Image Upload */}
              <div>
                <label className="block text-xs font-bold text-[#0A2558] mb-1">
                  Product Image *
                </label>

                <div className="flex items-center gap-4">
                  {form.image_url && (
                    <div className="relative w-20 h-20 rounded-xl overflow-hidden border border-slate-200 bg-[#F7FAFF] shrink-0">
                      <Image
                        src={form.image_url}
                        alt="Preview"
                        fill
                        sizes="80px"
                        className="object-cover"
                      />
                    </div>
                  )}

                  <label className="flex-1 cursor-pointer rounded-xl border-2 border-dashed border-slate-200 hover:border-[#0D5BC6] bg-[#F9FBFF] p-3.5 text-center transition-colors">
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={handleImageUpload}
                      className="sr-only"
                    />
                    <div className="flex flex-col items-center gap-1">
                      {uploadingImage ? (
                        <Loader2 className="w-5 h-5 text-[#0D5BC6] animate-spin" />
                      ) : (
                        <ImagePlus className="w-5 h-5 text-[#0D5BC6]" />
                      )}
                      <span className="text-xs font-semibold text-[#0A2558]">
                        {uploadingImage
                          ? 'Uploading to Supabase Storage...'
                          : form.image_url
                            ? 'Replace product photo'
                            : 'Upload product photo (JPEG, PNG, WebP)'}
                      </span>
                    </div>
                  </label>
                </div>
              </div>

              {/* In-Stock Toggle */}
              <div className="flex items-center justify-between rounded-xl bg-[#F7FAFF] px-4 py-3 border border-slate-100">
                <div>
                  <p className="text-sm font-bold text-[#0A2558]">In Stock</p>
                  <p className="text-xs text-slate-500">
                    Customers can add this product to cart
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={form.in_stock}
                  onClick={() =>
                    setForm((f) => ({ ...f, in_stock: !f.in_stock }))
                  }
                  className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
                    form.in_stock ? 'bg-[#0D5BC6]' : 'bg-slate-300'
                  }`}
                >
                  <span
                    className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                      form.in_stock ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setIsFormOpen(false)}
                  className="px-4 py-2.5 rounded-xl border border-slate-200 text-sm font-semibold text-slate-600 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving || uploadingImage}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#0D5BC6] hover:bg-[#0A4AA3] disabled:opacity-60 text-white text-sm font-bold"
                >
                  {saving && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>
                    {saving
                      ? 'Saving...'
                      : editingProduct
                        ? 'Save Changes'
                        : 'Create Product'}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deletingProduct && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0A2558]/45 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label="Confirm Delete Product"
        >
          <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-2xl space-y-4">
            <h2 className="text-lg font-extrabold text-[#0A2558]">Delete Product?</h2>
            <p className="text-sm text-slate-600">
              Are you sure you want to delete{' '}
              <span className="font-bold text-[#0A2558]">{deletingProduct.name}</span>?
              This action cannot be undone.
            </p>
            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setDeletingProduct(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-sm font-semibold text-slate-600 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleConfirmDelete}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-60 text-white text-sm font-bold"
              >
                {deleting && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>{deleting ? 'Deleting...' : 'Delete'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
