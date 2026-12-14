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
import { calculateDiscountPercent, formatINR } from '@/lib/format';
import { compressImageFile } from '@/lib/image/compress';
import {
  PRODUCT_CATEGORIES,
  type Product,
  type ProductCategory,
  type ProductSpecifications,
} from '@/types/product';

interface AdminDashboardClientProps {
  initialProducts: Product[];
  ownerEmail: string;
}

interface SpecRow {
  id: string;
  key: string;
  value: string;
}

interface ProductFormState {
  name: string;
  price: string;
  mrp: string;
  category: ProductCategory;
  brand: string;
  description: string;
  image_url: string;
  extra_images: string[];
  specs: SpecRow[];
  in_stock: boolean;
}

const SUGGESTED_SPEC_KEYS = [
  'Display Type',
  'Strap Material',
  'Case Material',
  'Dial Colour',
  'Size',
  'Weight',
  'Warranty',
  'Country of Origin',
];

function makeSpecRows(specs?: ProductSpecifications): SpecRow[] {
  if (!specs) return [];
  return Object.entries(specs).map(([key, value], idx) => ({
    id: `spec-${idx}-${Date.now()}`,
    key,
    value,
  }));
}

function createEmptyForm(): ProductFormState {
  return {
    name: '',
    price: '',
    mrp: '',
    category: 'Watches',
    brand: '',
    description: '',
    image_url: '',
    extra_images: [],
    specs: [
      { id: 'spec-default-1', key: 'Display Type', value: '' },
      { id: 'spec-default-2', key: 'Strap Material', value: '' },
    ],
    in_stock: true,
  };
}

export function AdminDashboardClient({
  initialProducts,
  ownerEmail,
}: AdminDashboardClientProps) {
  const router = useRouter();
  const [products, setProducts] = useState<Product[]>(initialProducts);
  const [searchQuery, setSearchQuery] = useState('');
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  // Add / Edit modal state
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [form, setForm] = useState<ProductFormState>(createEmptyForm);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploadingMain, setUploadingMain] = useState(false);
  const [uploadingExtra, setUploadingExtra] = useState(false);
  const [mainPreviewLocal, setMainPreviewLocal] = useState<string | null>(null);

  // Delete confirmation modal state
  const [deletingProduct, setDeletingProduct] = useState<Product | null>(null);
  const [deleting, setDeleting] = useState(false);

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return products;
    return products.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        p.brand.toLowerCase().includes(q)
    );
  }, [products, searchQuery]);

  const formDiscountPreview = useMemo(() => {
    const p = Number(form.price);
    const m = Number(form.mrp);
    if (!Number.isFinite(p) || !Number.isFinite(m)) return null;
    return calculateDiscountPercent(p, m);
  }, [form.price, form.mrp]);

  const openAddModal = () => {
    setEditingProduct(null);
    setForm(createEmptyForm());
    setMainPreviewLocal(null);
    setFormError(null);
    setIsFormOpen(true);
  };

  const openEditModal = (product: Product) => {
    setEditingProduct(product);
    setForm({
      name: product.name,
      price: String(product.price),
      mrp: product.mrp ? String(product.mrp) : '',
      category: product.category,
      brand: product.brand ?? '',
      description: product.description,
      image_url: product.image_url,
      extra_images: product.extra_images ?? [],
      specs: makeSpecRows(product.specifications),
      in_stock: product.in_stock,
    });
    setMainPreviewLocal(null);
    setFormError(null);
    setIsFormOpen(true);
  };

  const uploadSingleFile = async (file: File): Promise<string> => {
    const compressed = await compressImageFile(file, 1600, 0.85);
    const fd = new FormData();
    fd.append('file', compressed);

    const res = await fetch('/api/admin/upload', {
      method: 'POST',
      body: fd,
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Image upload failed.');
    }
    return data.url as string;
  };

  const handleMainImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setFormError(null);
    const previewUrl = URL.createObjectURL(file);
    setMainPreviewLocal(previewUrl);
    setUploadingMain(true);

    try {
      const uploadedUrl = await uploadSingleFile(file);
      setForm((prev) => ({ ...prev, image_url: uploadedUrl }));
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Image upload failed.');
    } finally {
      setUploadingMain(false);
    }
  };

  const handleExtraImagesUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    if (files.length === 0) return;

    setFormError(null);
    setUploadingExtra(true);

    try {
      const uploadedUrls: string[] = [];
      for (const file of files.slice(0, 6)) {
        const url = await uploadSingleFile(file);
        uploadedUrls.push(url);
      }
      setForm((prev) => ({
        ...prev,
        extra_images: [...prev.extra_images, ...uploadedUrls].slice(0, 8),
      }));
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Extra image upload failed.');
    } finally {
      setUploadingExtra(false);
      e.target.value = '';
    }
  };

  const removeExtraImage = (index: number) => {
    setForm((prev) => ({
      ...prev,
      extra_images: prev.extra_images.filter((_, idx) => idx !== index),
    }));
  };

  const addSpecRow = (presetKey = '') => {
    setForm((prev) => ({
      ...prev,
      specs: [
        ...prev.specs,
        {
          id: `spec-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          key: presetKey,
          value: '',
        },
      ],
    }));
  };

  const updateSpecRow = (id: string, field: 'key' | 'value', val: string) => {
    setForm((prev) => ({
      ...prev,
      specs: prev.specs.map((row) =>
        row.id === id ? { ...row, [field]: val } : row
      ),
    }));
  };

  const removeSpecRow = (id: string) => {
    setForm((prev) => ({
      ...prev,
      specs: prev.specs.filter((row) => row.id !== id),
    }));
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!form.image_url.trim()) {
      setFormError('Please upload a main product image first.');
      return;
    }

    const specifications: ProductSpecifications = {};
    for (const row of form.specs) {
      const k = row.key.trim();
      const v = row.value.trim();
      if (k && v) {
        specifications[k] = v;
      }
    }

    setSaving(true);
    try {
      const payload = {
        name: form.name.trim(),
        price: Number(form.price),
        mrp: form.mrp.trim() ? Number(form.mrp) : null,
        category: form.category,
        brand: form.brand.trim(),
        description: form.description.trim(),
        image_url: form.image_url.trim(),
        extra_images: form.extra_images,
        specifications,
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

  const handleQuickStockToggle = async (product: Product) => {
    setTogglingId(product.id);
    setErrorBanner(null);

    try {
      const res = await fetch(`/api/admin/products/${product.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ in_stock: !product.in_stock }),
      });

      const data = await res.json();
      if (!res.ok) {
        setErrorBanner(data.error || 'Failed to update stock status.');
        return;
      }

      setProducts((prev) =>
        prev.map((item) => (item.id === data.product.id ? data.product : item))
      );
      router.refresh();
    } catch {
      setErrorBanner('Network error while updating stock status.');
    } finally {
      setTogglingId(null);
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

  const activeMainPreview = mainPreviewLocal || form.image_url;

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
              <span className="hidden xs:inline">Sign Out</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-5 sm:py-8 space-y-5">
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
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3.5">
          <div>
            <h1 className="text-xl sm:text-2xl font-extrabold text-[#0A2558]">
              Products ({products.length})
            </h1>
            <p className="text-xs sm:text-sm text-slate-500">
              Add, edit, toggle stock status, or delete store products.
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            <div className="relative flex-1 sm:w-64">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search products..."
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
                : 'No products match your search'}
            </p>
            <p className="text-sm text-slate-500 mt-1">
              {products.length === 0
                ? 'Tap "Add Product" to publish your first gadget.'
                : 'Try clearing the search box.'}
            </p>
          </div>
        ) : (
          <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden shadow-xs">
            <div className="divide-y divide-slate-100">
              {filteredProducts.map((product) => {
                const discountPct = calculateDiscountPercent(product.price, product.mrp);
                return (
                  <div
                    key={product.id}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-3.5 p-3.5 sm:p-4 hover:bg-slate-50/70 transition-colors"
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <div className="relative w-16 h-16 rounded-xl overflow-hidden bg-white shrink-0 border border-slate-200 p-1">
                        <Image
                          src={product.image_url}
                          alt={product.name}
                          fill
                          sizes="64px"
                          className="object-contain p-0.5"
                        />
                      </div>

                      <div className="min-w-0">
                        <p className="text-sm sm:text-base font-bold text-[#0A2558] line-clamp-2 sm:truncate">
                          {product.name}
                        </p>
                        <div className="flex items-center gap-2 mt-1 flex-wrap">
                          <span className="text-sm font-extrabold text-[#0D5BC6]">
                            {formatINR(product.price)}
                          </span>
                          {discountPct && product.mrp && (
                            <span className="text-xs text-slate-400 line-through">
                              {formatINR(product.mrp)}
                            </span>
                          )}
                          <span className="px-2 py-0.5 rounded-full bg-[#EEF4FF] text-[#0A2558] text-[11px] font-semibold">
                            {product.category}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Quick In-Stock Toggle + Edit + Delete */}
                    <div className="flex items-center justify-between sm:justify-end gap-2 shrink-0 pt-2 sm:pt-0 border-t sm:border-t-0 border-slate-100">
                      <button
                        type="button"
                        disabled={togglingId === product.id}
                        onClick={() => handleQuickStockToggle(product)}
                        className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold transition-colors ${
                          product.in_stock
                            ? 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                            : 'bg-red-50 text-red-700 hover:bg-red-100'
                        }`}
                      >
                        <span
                          className={`w-2 h-2 rounded-full ${
                            product.in_stock ? 'bg-emerald-500' : 'bg-red-500'
                          }`}
                        />
                        <span>
                          {togglingId === product.id
                            ? 'Saving...'
                            : product.in_stock
                              ? 'In Stock'
                              : 'Out of Stock'}
                        </span>
                      </button>

                      <div className="flex items-center gap-2">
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
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </main>

      {/* Add / Edit Product Modal (Mobile-first full-height friendly) */}
      {isFormOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 bg-[#0A2558]/45 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label={editingProduct ? 'Edit Product' : 'Add Product'}
        >
          <div className="w-full sm:max-w-2xl max-h-[94vh] overflow-y-auto rounded-t-2xl sm:rounded-2xl bg-white p-4 sm:p-6 shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 sticky top-0 bg-white z-10">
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
              {/* Name */}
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

              {/* Price & MRP */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-[#0A2558] mb-1">
                    Selling Price (₹) *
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
                    MRP (₹, optional)
                    {formDiscountPreview ? (
                      <span className="ml-1.5 text-emerald-600">
                        ({formDiscountPreview}% off)
                      </span>
                    ) : null}
                  </label>
                  <input
                    type="number"
                    min={0}
                    step={1}
                    value={form.mrp}
                    onChange={(e) => setForm((f) => ({ ...f, mrp: e.target.value }))}
                    placeholder="2999"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#0D5BC6]"
                  />
                </div>
              </div>

              {/* Category & Brand */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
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

                <div>
                  <label className="block text-xs font-bold text-[#0A2558] mb-1">
                    Brand (optional)
                  </label>
                  <input
                    type="text"
                    value={form.brand}
                    onChange={(e) => setForm((f) => ({ ...f, brand: e.target.value }))}
                    placeholder="e.g. Generic, boAt, Noise"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#0D5BC6]"
                  />
                </div>
              </div>

              {/* Main Image Upload */}
              <div>
                <label className="block text-xs font-bold text-[#0A2558] mb-1">
                  Main Product Image * (auto-compressed for fast loading)
                </label>

                <div className="flex items-center gap-3.5">
                  {activeMainPreview && (
                    <div className="relative w-20 h-20 rounded-xl overflow-hidden border border-slate-200 bg-white shrink-0 p-1">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={activeMainPreview}
                        alt="Main preview"
                        className="w-full h-full object-contain"
                      />
                    </div>
                  )}

                  <label className="flex-1 cursor-pointer rounded-xl border-2 border-dashed border-slate-200 hover:border-[#0D5BC6] bg-[#F9FBFF] p-3.5 text-center transition-colors">
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={handleMainImageUpload}
                      className="sr-only"
                    />
                    <div className="flex flex-col items-center gap-1">
                      {uploadingMain ? (
                        <Loader2 className="w-5 h-5 text-[#0D5BC6] animate-spin" />
                      ) : (
                        <ImagePlus className="w-5 h-5 text-[#0D5BC6]" />
                      )}
                      <span className="text-xs font-semibold text-[#0A2558]">
                        {uploadingMain
                          ? 'Compressing & uploading...'
                          : form.image_url
                            ? 'Tap to replace main photo'
                            : 'Tap to upload main photo'}
                      </span>
                    </div>
                  </label>
                </div>
              </div>

              {/* Extra Images Upload */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-bold text-[#0A2558]">
                    Extra Gallery Images (optional, up to 8)
                  </label>
                  <label className="cursor-pointer inline-flex items-center gap-1 text-xs font-bold text-[#0D5BC6] hover:underline">
                    <input
                      type="file"
                      multiple
                      accept="image/jpeg,image/png,image/webp"
                      onChange={handleExtraImagesUpload}
                      className="sr-only"
                    />
                    {uploadingExtra ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>Uploading...</span>
                      </>
                    ) : (
                      <>
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add Gallery Photos</span>
                      </>
                    )}
                  </label>
                </div>

                {form.extra_images.length > 0 && (
                  <div className="flex items-center gap-2.5 overflow-x-auto py-1">
                    {form.extra_images.map((url, idx) => (
                      <div
                        key={`${url}-${idx}`}
                        className="relative w-16 h-16 rounded-xl border border-slate-200 bg-white shrink-0 p-1"
                      >
                        <Image
                          src={url}
                          alt={`Extra ${idx + 1}`}
                          fill
                          sizes="64px"
                          className="object-contain p-1"
                        />
                        <button
                          type="button"
                          onClick={() => removeExtraImage(idx)}
                          aria-label={`Remove extra image ${idx + 1}`}
                          className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-red-600 text-white flex items-center justify-center shadow"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Specifications Key-Value Editor */}
              <div className="rounded-xl border border-slate-200 bg-[#F9FBFF] p-3.5 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[#0A2558]">
                    Specifications (Product Details Table)
                  </span>
                  <button
                    type="button"
                    onClick={() => addSpecRow()}
                    className="inline-flex items-center gap-1 text-xs font-bold text-[#0D5BC6] hover:underline"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Row</span>
                  </button>
                </div>

                {/* Quick preset chips for easy phone entry */}
                <div className="flex items-center gap-1.5 flex-wrap">
                  {SUGGESTED_SPEC_KEYS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => addSpecRow(preset)}
                      className="px-2 py-0.5 rounded-full bg-white border border-slate-200 text-[11px] font-medium text-[#0A2558] hover:border-[#0D5BC6]"
                    >
                      + {preset}
                    </button>
                  ))}
                </div>

                <div className="space-y-2">
                  {form.specs.map((row) => (
                    <div key={row.id} className="flex items-center gap-2">
                      <input
                        type="text"
                        value={row.key}
                        onChange={(e) => updateSpecRow(row.id, 'key', e.target.value)}
                        placeholder="Label (e.g. Strap Material)"
                        className="w-2/5 px-2.5 py-2 rounded-lg border border-slate-200 bg-white text-xs focus:outline-none focus:ring-2 focus:ring-[#0D5BC6]"
                      />
                      <input
                        type="text"
                        value={row.value}
                        onChange={(e) => updateSpecRow(row.id, 'value', e.target.value)}
                        placeholder="Value (e.g. Stainless Steel)"
                        className="flex-1 px-2.5 py-2 rounded-lg border border-slate-200 bg-white text-xs focus:outline-none focus:ring-2 focus:ring-[#0D5BC6]"
                      />
                      <button
                        type="button"
                        onClick={() => removeSpecRow(row.id)}
                        aria-label="Remove specification row"
                        className="p-2 text-slate-400 hover:text-red-600"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {/* Description */}
              <div>
                <label className="block text-xs font-bold text-[#0A2558] mb-1">
                  Description (line breaks & bullet points preserved)
                </label>
                <textarea
                  rows={4}
                  value={form.description}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, description: e.target.value }))
                  }
                  placeholder="• Feature 1&#10;• Feature 2&#10;Package weight: 128g"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#0D5BC6]"
                />
              </div>

              {/* In-Stock Toggle */}
              <div className="flex items-center justify-between rounded-xl bg-[#F7FAFF] px-4 py-3 border border-slate-100">
                <div>
                  <p className="text-sm font-bold text-[#0A2558]">In Stock</p>
                  <p className="text-xs text-slate-500">
                    Customers can add this product to cart or buy now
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

              <div className="flex items-center justify-end gap-2.5 pt-2 sticky bottom-0 bg-white py-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsFormOpen(false)}
                  className="px-4 py-2.5 rounded-xl border border-slate-200 text-sm font-semibold text-slate-600 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving || uploadingMain || uploadingExtra}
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
