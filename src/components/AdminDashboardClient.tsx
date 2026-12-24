'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertCircle,
  AlertTriangle,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  BarChart3,
  Bell,
  Check,
  Copy,
  Download,
  ExternalLink,
  ImagePlus,
  Loader2,
  LogOut,
  MapPin,
  MessageSquare,
  Package,
  Pencil,
  Plus,
  Printer,
  Search,
  Settings,
  ShoppingBag,
  Sparkles,
  Star,
  Tag,
  Trash2,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  isAlertableOrder,
  useAdminLiveAlerts,
} from '@/components/AdminLiveAlertsProvider';
import { AdminCouponsManager } from '@/components/AdminCouponsManager';
import {
  AdminVideoUploader,
  getVideoDraftDisplayTitle,
  type AdminVideoDraft,
} from '@/components/AdminVideoUploader';
import { CategoryVisual, type DisplayCategory } from '@/components/CategoryIcons';
import { StoreLogo, WhatsAppIcon } from '@/components/StoreLogo';
import {
  MAX_PRODUCT_IMAGES,
  MAX_TOTAL_VIDEOS,
  VIDEO_STORAGE_WARNING_MB,
} from '@/lib/constants';
import { checkProductCompliance } from '@/lib/compliance';
import { calculateDiscountPercent, formatINR } from '@/lib/format';
import {
  DEFAULT_STORE_SETTINGS,
  isOnlinePaymentMethod,
  normalizeOrderStatus,
  ORDER_STATUS_LABELS,
} from '@/lib/pricing';
import {
  compressImageFile,
  generateAutoDesktopBannerFromMobile,
  processDesktopHeroBannerFile,
  processHeroBannerFile,
  processSquareHeroBannerFile,
} from '@/lib/image/compress';
import { POLICY_PAGES, type PolicySlug } from '@/lib/policies';
import {
  buildCustomerWhatsAppInvoiceHref,
  formatSellerShippingLabelText,
} from '@/lib/orders/invoice-and-label';
import { parseReviewPhotoUrls } from '@/lib/reviews/photos';
import {
  PRODUCT_CATEGORIES,
  PRODUCT_TAGS,
  type Product,
  type ProductCategory,
  type ProductSpecifications,
  type ProductVideo,
} from '@/types/product';
import type {
  Coupon,
  CustomerRecord,
  HeroBanner,
  OrderRecord,
  OrderStatus,
  Review,
  ServiceablePincode,
  StorePolicies,
  StoreSettings,
} from '@/types/store';

type AdminTab =
  | 'dashboard'
  | 'products'
  | 'orders'
  | 'customers'
  | 'reviews'
  | 'banners'
  | 'coupons'
  | 'pincodes'
  | 'settings';

interface AdminOrderQueryState {
  q?: string;
  status?: string;
  method?: string;
  payment?: string;
  from?: string;
  to?: string;
  page?: number;
}

interface AdminDashboardClientProps {
  ownerEmail: string;
  initialProducts: Product[];
  initialOrders: OrderRecord[];
  initialCustomers: CustomerRecord[];
  initialReviews: Review[];
  initialBanners: HeroBanner[];
  initialCoupons: Coupon[];
  initialPincodes: ServiceablePincode[];
  initialSettings: StoreSettings;
  initialTab?: AdminTab;
  initialOrderQuery?: AdminOrderQueryState;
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
  colour: string;
  stock_count: string;
  warranty: string;
  tags: string[];
  offer_ends_at: string;
  description: string;
  images: string[];
  specs: SpecRow[];
  in_stock: boolean;
  show_in_new_arrivals: boolean;
}

function createEmptyProductForm(): ProductFormState {
  return {
    name: '',
    price: '',
    mrp: '',
    category: "Men's Watches",
    brand: '',
    colour: '',
    stock_count: '25',
    warranty: '',
    tags: [],
    offer_ends_at: '',
    description: '',
    images: [],
    specs: [
      { id: 's-1', key: 'Display Type', value: '' },
      { id: 's-2', key: 'Strap Material', value: '' },
    ],
    in_stock: true,
    show_in_new_arrivals: true,
  };
}

export function AdminDashboardClient({
  ownerEmail,
  initialProducts,
  initialOrders,
  initialCustomers,
  initialReviews,
  initialBanners,
  initialCoupons,
  initialPincodes,
  initialSettings,
  initialTab = 'dashboard',
  initialOrderQuery,
}: AdminDashboardClientProps) {
  const router = useRouter();
  const alerts = useAdminLiveAlerts();
  const [activeTab, setActiveTab] = useState<AdminTab>(initialTab);
  const [bannerMsg, setBannerMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Store state slices
  const [products, setProducts] = useState<Product[]>(initialProducts);
  const [orders, setOrders] = useState<OrderRecord[]>(initialOrders);

  useEffect(() => {
    alerts?.seedInitialOrders(initialOrders);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (alerts?.liveOrders && alerts.liveOrders.length > 0) {
      setOrders(alerts.liveOrders);
    }
  }, [alerts?.liveOrders]);
  const [customers, setCustomers] = useState<CustomerRecord[]>(initialCustomers);
  const [reviews, setReviews] = useState<Review[]>(initialReviews);
  const [editingReviewId, setEditingReviewId] = useState<string | null>(null);
  const [editRevName, setEditRevName] = useState('');
  const [editRevRating, setEditRevRating] = useState(5);
  const [editRevComment, setEditRevComment] = useState('');
  const [editRevPhotos, setEditRevPhotos] = useState<string[]>([]);
  const [editRevApproved, setEditRevApproved] = useState(true);
  const [savingReview, setSavingReview] = useState(false);
  const [copiedOrderLabelId, setCopiedOrderLabelId] = useState<string | null>(null);
  const [banners, setBanners] = useState<HeroBanner[]>(initialBanners);
  const [coupons] = useState<Coupon[]>(initialCoupons);
  const [pincodes, setPincodes] = useState<ServiceablePincode[]>(initialPincodes);
  const [settings, setSettings] = useState<StoreSettings>(initialSettings);

  // Products UI state
  const [productSearch, setProductSearch] = useState('');
  const [isProductModalOpen, setIsProductModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [form, setForm] = useState<ProductFormState>(createEmptyProductForm);
  const [formError, setFormError] = useState<string | null>(null);
  const [lowResWarning, setLowResWarning] = useState<string | null>(null);
  const [imageLimitMsg, setImageLimitMsg] = useState<string | null>(null);
  const [sessionUploadedUrls, setSessionUploadedUrls] = useState<string[]>([]);
  const [videoDrafts, setVideoDrafts] = useState<AdminVideoDraft[]>([]);
  const [sessionUploadedVideos, setSessionUploadedVideos] = useState<ProductVideo[]>([]);
  const [dragFileOver, setDragFileOver] = useState(false);
  const [draggedIdx, setDraggedIdx] = useState<number | null>(null);
  const [savingProduct, setSavingProduct] = useState(false);
  const [uploadingImg, setUploadingImg] = useState(false);
  const [deletingProduct, setDeletingProduct] = useState<Product | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Orders filters & detail modal (URL-synced so Back button restores exact filters, page & scroll)
  const [orderSearch, setOrderSearch] = useState(initialOrderQuery?.q ?? '');
  const [orderStatusFilter, setOrderStatusFilter] = useState<string>(
    initialOrderQuery?.status || 'all'
  );
  const [orderPaymentMethodFilter, setOrderPaymentMethodFilter] = useState<string>(
    initialOrderQuery?.method || 'all'
  );
  const [orderPaymentStatusFilter, setOrderPaymentStatusFilter] = useState<string>(
    initialOrderQuery?.payment || 'all'
  );
  const [orderDateFrom, setOrderDateFrom] = useState<string>(
    initialOrderQuery?.from ?? ''
  );
  const [orderDateTo, setOrderDateTo] = useState<string>(
    initialOrderQuery?.to ?? ''
  );
  const [selectedOrder, setSelectedOrder] = useState<OrderRecord | null>(null);
  const [trackingDraft, setTrackingDraft] = useState<string>('');
  const [savingOrderId, setSavingOrderId] = useState<string | null>(null);
  const [ordersPage, setOrdersPage] = useState(
    Math.max(1, initialOrderQuery?.page ?? 1)
  );

  const ordersReturnUrl = useMemo(() => {
    const params = new URLSearchParams();
    if (orderSearch.trim()) params.set('q', orderSearch.trim());
    if (orderStatusFilter && orderStatusFilter !== 'all') {
      params.set('status', orderStatusFilter);
    }
    if (orderPaymentMethodFilter && orderPaymentMethodFilter !== 'all') {
      params.set('method', orderPaymentMethodFilter);
    }
    if (orderPaymentStatusFilter && orderPaymentStatusFilter !== 'all') {
      params.set('payment', orderPaymentStatusFilter);
    }
    if (orderDateFrom) params.set('from', orderDateFrom);
    if (orderDateTo) params.set('to', orderDateTo);
    if (ordersPage > 1) params.set('page', String(ordersPage));
    const qs = params.toString();
    return qs ? `/admin/orders?${qs}` : '/admin/orders';
  }, [
    orderSearch,
    orderStatusFilter,
    orderPaymentMethodFilter,
    orderPaymentStatusFilter,
    orderDateFrom,
    orderDateTo,
    ordersPage,
  ]);

  useEffect(() => {
    if (typeof window === 'undefined' || activeTab !== 'orders') return;
    const currentPath = window.location.pathname + window.location.search;
    if (currentPath !== ordersReturnUrl) {
      try {
        window.history.replaceState(null, '', ordersReturnUrl);
      } catch {
        // Ignore
      }
    }
  }, [activeTab, ordersReturnUrl]);

  useEffect(() => {
    if (typeof window === 'undefined' || activeTab !== 'orders') return;
    try {
      const savedScroll = window.sessionStorage.getItem('cg_admin_orders_scroll_y');
      if (savedScroll !== null) {
        const y = Number(savedScroll);
        window.sessionStorage.removeItem('cg_admin_orders_scroll_y');
        if (Number.isFinite(y) && y > 0) {
          window.requestAnimationFrame(() => {
            window.scrollTo({ top: y, behavior: 'auto' });
          });
        }
      }
    } catch {
      // Ignore
    }
  }, [activeTab]);

  const rememberOrdersScroll = () => {
    if (typeof window === 'undefined') return;
    try {
      window.sessionStorage.setItem(
        'cg_admin_orders_scroll_y',
        String(Math.max(0, Math.round(window.scrollY)))
      );
    } catch {
      // Ignore
    }
  };

  // Notifications & Push state (Settings > Notifications)
  const [ownerEmailsText, setOwnerEmailsText] = useState(
    (initialSettings.notification_settings?.owner_emails ?? ['chennaigadgets4u@gmail.com']).join(', ')
  );
  const [notifBackendStatus, setNotifBackendStatus] = useState<{
    vapidConfigured: boolean;
    vapidPublicKey: string;
    telegramConfigured: boolean;
    emailConfigured: boolean;
    subscriptionCount: number;
  } | null>(null);
  const [enablingPush, setEnablingPush] = useState(false);
  const [sendingTestPush, setSendingTestPush] = useState(false);

  useEffect(() => {
    fetch('/api/admin/push-subscriptions', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data) setNotifBackendStatus(data);
      })
      .catch(() => {});
  }, []);

  // Customers filters
  const [custSearch, setCustSearch] = useState('');
  const [custConsentOnly, setCustConsentOnly] = useState(false);
  const [custCity, setCustCity] = useState('All');

  // Banners form state
  const [bannerTitle, setBannerTitle] = useState('');
  const [bannerSubtitle, setBannerSubtitle] = useState('');
  const [bannerCta, setBannerCta] = useState('Shop Now');
  const [bannerHref, setBannerHref] = useState('#new-arrivals');
  const [bannerImage, setBannerImage] = useState('');
  const [bannerSquareImage, setBannerSquareImage] = useState('');
  const [bannerDesktopImage, setBannerDesktopImage] = useState('');
  const [bannerDesktopAuto, setBannerDesktopAuto] = useState(false);
  const [bannerFocalPoint, setBannerFocalPoint] = useState('50% 45%');
  const [bannerLowResWarn, setBannerLowResWarn] = useState<string | null>(null);
  const [bannerSquareWarn, setBannerSquareWarn] = useState<string | null>(null);
  const [bannerDesktopWarn, setBannerDesktopWarn] = useState<string | null>(null);
  const [uploadingBannerImg, setUploadingBannerImg] = useState(false);
  const [uploadingSquareBannerImg, setUploadingSquareBannerImg] = useState(false);
  const [uploadingDesktopBannerImg, setUploadingDesktopBannerImg] = useState(false);

  // Settings > Post-purchase coupon test message state
  const [testCouponPhone, setTestCouponPhone] = useState('7305142434');
  const [sendingTestCouponMsg, setSendingTestCouponMsg] = useState(false);

  // Pincode form state
  const [pinCode, setPinCode] = useState('');
  const [pinCity, setPinCity] = useState('');
  const [pinState, setPinState] = useState('');
  const [pinDays, setPinDays] = useState('3');
  const [pinCod, setPinCod] = useState(true);

  // Settings form state
  const [announcementsText, setAnnouncementsText] = useState(
    (initialSettings.announcements ?? []).join('\n')
  );
  const [policiesDraft, setPoliciesDraft] = useState<StorePolicies>(
    initialSettings.policies ?? {}
  );
  const [savingSettings, setSavingSettings] = useState(false);
  const [uploadingCategoryImg, setUploadingCategoryImg] = useState<DisplayCategory | null>(null);

  // Dashboard metrics
  const metrics = useMemo(() => {
    const revenue = orders
      .filter(
        (o) =>
          o.payment_status === 'paid' ||
          o.payment_status === 'cod_collected' ||
          o.payment_status === 'cod'
      )
      .reduce((sum, o) => sum + (o.total_amount || 0), 0);
    const lowStock = products.filter((p) => !p.in_stock || p.stock_count <= 5);
    const pendingReviews = reviews.filter((r) => !r.is_approved);
    return {
      totalOrders: orders.length,
      revenue,
      lowStockCount: lowStock.length,
      pendingReviewsCount: pendingReviews.length,
    };
  }, [orders, products, reviews]);

  const filteredProducts = useMemo(() => {
    const q = productSearch.trim().toLowerCase();
    if (!q) return products;
    return products.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        p.brand.toLowerCase().includes(q)
    );
  }, [products, productSearch]);

  const filteredOrders = useMemo(() => {
    const q = orderSearch.trim().toLowerCase();
    return orders.filter((o) => {
      if (q) {
        const itemHit =
          Array.isArray(o.items) &&
          o.items.some((item) => item.name?.toLowerCase().includes(q));
        const hit =
          o.order_number.toLowerCase().includes(q) ||
          o.customer_name.toLowerCase().includes(q) ||
          o.customer_phone.includes(q) ||
          itemHit;
        if (!hit) return false;
      }
      if (
        orderStatusFilter !== 'all' &&
        normalizeOrderStatus(o.order_status) !== orderStatusFilter
      ) {
        return false;
      }
      if (orderPaymentMethodFilter !== 'all') {
        const normMethod = isOnlinePaymentMethod(o.payment_method) ? 'online' : 'cod';
        if (normMethod !== orderPaymentMethodFilter) return false;
      }
      if (
        orderPaymentStatusFilter !== 'all' &&
        o.payment_status !== orderPaymentStatusFilter
      ) {
        return false;
      }
      if (orderDateFrom) {
        if (o.created_at.slice(0, 10) < orderDateFrom) return false;
      }
      if (orderDateTo) {
        if (o.created_at.slice(0, 10) > orderDateTo) return false;
      }
      return true;
    });
  }, [
    orders,
    orderSearch,
    orderStatusFilter,
    orderPaymentMethodFilter,
    orderPaymentStatusFilter,
    orderDateFrom,
    orderDateTo,
  ]);

  const customerCities = useMemo(() => {
    const set = new Set<string>();
    customers.forEach((c) => {
      if (c.city.trim()) set.add(c.city.trim());
    });
    return Array.from(set).sort();
  }, [customers]);

  const filteredCustomers = useMemo(() => {
    const q = custSearch.trim().toLowerCase();
    return customers.filter((c) => {
      if (custConsentOnly && !c.marketing_consent) return false;
      if (custCity !== 'All' && c.city.trim() !== custCity) return false;
      if (
        q &&
        !c.name.toLowerCase().includes(q) &&
        !c.phone.includes(q) &&
        !c.city.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [customers, custSearch, custConsentOnly, custCity]);

  const callStoreOps = async (action: string, payload: Record<string, unknown>) => {
    setBannerMsg(null);
    const res = await fetch('/api/admin/store-ops', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action, payload }),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Operation failed.');
    }
    return data;
  };

  const uploadHeroBannerImage = async (file: File): Promise<string> => {
    setBannerLowResWarn(null);
    const processed = await processHeroBannerFile(file, 1296, 1620, 0.92);
    const warnings: string[] = [];
    if (processed.isWrongAspectRatio) {
      warnings.push('Use portrait 4:5 banners (1296 x 1620) for the best result.');
    }
    if (processed.isLowResolution) {
      warnings.push(
        `Low resolution (${processed.originalWidth}×${processed.originalHeight}px — width below 1000px).`
      );
    }
    if (warnings.length > 0) {
      setBannerLowResWarn(warnings.join(' '));
    }
    const fd = new FormData();
    fd.append('file', processed.file);
    fd.append('kind', 'hero');
    const res = await fetch('/api/admin/upload', { method: 'POST', body: fd });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Mobile banner image upload failed.');

    // Auto-generate 1920x960 (2:1) desktop fallback if no custom desktop banner is uploaded yet
    if (!bannerDesktopImage) {
      const autoDeskFile = await generateAutoDesktopBannerFromMobile(file);
      const deskFd = new FormData();
      deskFd.append('file', autoDeskFile);
      deskFd.append('kind', 'hero');
      const deskRes = await fetch('/api/admin/upload', { method: 'POST', body: deskFd });
      const deskData = await deskRes.json();
      if (deskRes.ok && deskData.url) {
        setBannerDesktopImage(deskData.url as string);
        setBannerDesktopAuto(true);
        setBannerDesktopWarn('Upload a real landscape banner (1920 x 960) for the best result.');
      }
    }

    return data.url as string;
  };

  const uploadDesktopHeroBannerImage = async (file: File): Promise<string> => {
    setBannerDesktopWarn(null);
    const processed = await processDesktopHeroBannerFile(file, 1920, 960, 0.92);
    const warnings: string[] = [];
    if (processed.isWrongAspectRatio) {
      warnings.push('Upload a real landscape banner (1920 x 960) for the best result.');
    }
    if (processed.isLowResolution) {
      warnings.push(
        `Low resolution (${processed.originalWidth}×${processed.originalHeight}px — width below 1200px).`
      );
    }
    if (warnings.length > 0) {
      setBannerDesktopWarn(warnings.join(' '));
    }
    const fd = new FormData();
    fd.append('file', processed.file);
    fd.append('kind', 'hero');
    const res = await fetch('/api/admin/upload', { method: 'POST', body: fd });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Desktop banner image upload failed.');
    setBannerDesktopAuto(Boolean(processed.isWrongAspectRatio));
    return data.url as string;
  };

  const uploadSquareHeroBannerImage = async (file: File): Promise<string> => {
    setBannerSquareWarn(null);
    const processed = await processSquareHeroBannerFile(file, 1200, 0.92);
    const warnings: string[] = [];
    if (processed.isWrongAspectRatio) {
      warnings.push('Use a square 1:1 banner (1200 x 1200) for the best phone result.');
    }
    if (processed.isLowResolution) {
      warnings.push(
        `Low resolution (${processed.originalWidth}×${processed.originalHeight}px — width below 800px).`
      );
    }
    if (warnings.length > 0) {
      setBannerSquareWarn(warnings.join(' '));
    }
    const fd = new FormData();
    fd.append('file', processed.file);
    fd.append('kind', 'hero');
    const res = await fetch('/api/admin/upload', { method: 'POST', body: fd });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Square mobile banner upload failed.');
    return data.url as string;
  };

  const uploadSingleImage = async (file: File): Promise<string> => {
    const compressed = await compressImageFile(file, 1600, 0.85);
    if (compressed.isLowResolution) {
      setLowResWarning(
        `Low resolution, this photo may look blurry (${compressed.originalWidth}×${compressed.originalHeight}px — shorter side under 800px).`
      );
    }
    const fd = new FormData();
    fd.append('file', compressed.file);
    const res = await fetch('/api/admin/upload', { method: 'POST', body: fd });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Image upload failed.');
    return data.url as string;
  };

  const deleteStorageUrls = async (urls: string[]) => {
    if (urls.length === 0) return;
    try {
      await fetch('/api/admin/upload', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ urls }),
      });
    } catch {
      // Best-effort cleanup of abandoned uploads
    }
  };

  const handleMultiImageFiles = async (rawFiles: File[]) => {
    const imageFiles = rawFiles.filter((f) => f.type.startsWith('image/'));
    if (imageFiles.length === 0) return;

    const remaining = MAX_PRODUCT_IMAGES - form.images.length;
    if (remaining <= 0) {
      setImageLimitMsg('Maximum 5 photos per product. Remove one to add another.');
      return;
    }

    if (imageFiles.length > remaining) {
      setImageLimitMsg(
        `Maximum 5 photos per product. Extra ${imageFiles.length - remaining} file(s) ignored.`
      );
    } else {
      setImageLimitMsg(null);
    }

    const toUpload = imageFiles.slice(0, remaining);
    setUploadingImg(true);
    setFormError(null);
    try {
      const uploaded: string[] = [];
      for (const file of toUpload) {
        const url = await uploadSingleImage(file);
        uploaded.push(url);
      }
      setSessionUploadedUrls((prev) => [...prev, ...uploaded]);
      setForm((prev) => ({
        ...prev,
        images: [...prev.images, ...uploaded].slice(0, MAX_PRODUCT_IMAGES),
      }));
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Image upload failed.');
    } finally {
      setUploadingImg(false);
    }
  };

  const handleRemoveImageAt = (index: number) => {
    const targetUrl = form.images[index];
    setImageLimitMsg(null);
    setForm((prev) => ({
      ...prev,
      images: prev.images.filter((_, i) => i !== index),
    }));
    if (targetUrl && sessionUploadedUrls.includes(targetUrl)) {
      setSessionUploadedUrls((prev) => prev.filter((u) => u !== targetUrl));
      void deleteStorageUrls([targetUrl]);
    }
  };

  const handleMoveImage = (fromIdx: number, toIdx: number) => {
    if (fromIdx === toIdx || toIdx < 0 || toIdx >= form.images.length) return;
    setForm((prev) => {
      const next = [...prev.images];
      const [moved] = next.splice(fromIdx, 1);
      next.splice(toIdx, 0, moved);
      return { ...prev, images: next };
    });
  };

  const handleSetMainImage = (idx: number) => {
    if (idx <= 0 || idx >= form.images.length) return;
    handleMoveImage(idx, 0);
  };

  const deleteUploadedVideoObject = async (video: ProductVideo) => {
    try {
      await fetch('/api/admin/video-upload', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          storagePath: video.storage_path,
          publicUrl: video.public_url,
          posterUrl: video.poster_url,
        }),
      });
    } catch {
      // Ignore cleanup failure
    }
  };

  const closeProductModal = () => {
    if (sessionUploadedUrls.length > 0) {
      void deleteStorageUrls(sessionUploadedUrls);
      setSessionUploadedUrls([]);
    }
    if (sessionUploadedVideos.length > 0) {
      for (const vid of sessionUploadedVideos) {
        void deleteUploadedVideoObject(vid);
      }
      setSessionUploadedVideos([]);
    }
    setVideoDrafts([]);
    setIsProductModalOpen(false);
  };

  const openAddProduct = () => {
    setEditingProduct(null);
    setForm(createEmptyProductForm());
    setFormError(null);
    setLowResWarning(null);
    setImageLimitMsg(null);
    setSessionUploadedUrls([]);
    setSessionUploadedVideos([]);
    setVideoDrafts([]);
    setIsProductModalOpen(true);
  };

  const openEditProduct = (p: Product) => {
    const initialList =
      p.images && p.images.length > 0
        ? p.images.slice(0, MAX_PRODUCT_IMAGES)
        : [p.image_url, ...(p.extra_images ?? [])]
            .filter(Boolean)
            .slice(0, MAX_PRODUCT_IMAGES);
    setEditingProduct(p);
    setForm({
      name: p.name,
      price: String(p.price),
      mrp: p.mrp ? String(p.mrp) : '',
      category: p.category,
      brand: p.brand,
      colour: p.colour,
      stock_count: String(p.stock_count),
      warranty: p.warranty,
      tags: p.tags ?? [],
      offer_ends_at: p.offer_ends_at ? p.offer_ends_at.slice(0, 16) : '',
      description: p.description,
      images: initialList,
      specs: Object.entries(p.specifications ?? {}).map(([key, value], i) => ({
        id: `spec-${i}-${Date.now()}`,
        key,
        value,
      })),
      in_stock: p.in_stock,
      show_in_new_arrivals: p.show_in_new_arrivals !== false,
    });
    setVideoDrafts(
      (p.videos ?? []).slice(0, MAX_TOTAL_VIDEOS).map((v, idx) => ({
        localId: v.id || `saved-vid-${idx}`,
        fileName: getVideoDraftDisplayTitle(v, idx),
        previewThumbUrl: v.poster_url || undefined,
        status: 'ready',
        progress: 100,
        coverSecond: 0.5,
        video: {
          ...v,
          provider: v.provider || 'upload',
        },
      }))
    );
    setFormError(null);
    setLowResWarning(null);
    setImageLimitMsg(null);
    setSessionUploadedUrls([]);
    setSessionUploadedVideos([]);
    setIsProductModalOpen(true);
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (form.images.length === 0) {
      setFormError('Please upload at least 1 product photo (max 5).');
      return;
    }
    if (form.images.length > MAX_PRODUCT_IMAGES) {
      setFormError('Maximum 5 photos per product.');
      return;
    }
    if (
      videoDrafts.some(
        (v) => v.status === 'uploading' || v.status === 'processing'
      )
    ) {
      setFormError('Please wait for product videos to finish uploading.');
      return;
    }
    if (videoDrafts.some((v) => v.status === 'failed')) {
      setFormError(
        'One or more videos failed to upload. Tap Retry or remove the failed video before saving.'
      );
      return;
    }

    const specifications: ProductSpecifications = {};
    for (const r of form.specs) {
      if (r.key.trim() && r.value.trim()) {
        specifications[r.key.trim()] = r.value.trim();
      }
    }

    const compliance = checkProductCompliance({
      name: form.name,
      brand: form.brand,
      description: form.description,
      specifications,
    });
    if (!compliance.ok) {
      setFormError(compliance.error);
      return;
    }

    setSavingProduct(true);
    try {
      const payload = {
        name: form.name.trim(),
        price: Number(form.price),
        mrp: form.mrp.trim() ? Number(form.mrp) : null,
        category: form.category,
        brand: form.brand.trim(),
        colour: form.colour.trim(),
        stock_count: Number(form.stock_count) || 0,
        warranty: form.warranty.trim(),
        tags: form.tags,
        offer_ends_at: form.offer_ends_at
          ? new Date(form.offer_ends_at).toISOString()
          : null,
        description: form.description.trim(),
        images: form.images,
        image_url: form.images[0],
        extra_images: form.images.slice(1),
        videos: videoDrafts
          .filter((d) => d.status === 'ready')
          .map((d, idx) => ({ ...d.video, position: idx })),
        specifications,
        in_stock: form.in_stock,
        show_in_new_arrivals: form.show_in_new_arrivals,
      };

      const url = editingProduct
        ? `/api/admin/products/${editingProduct.id}`
        : '/api/admin/products';
      const method = editingProduct ? 'PATCH' : 'POST';

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setFormError(data.error || 'Failed to save product.');
        return;
      }

      if (editingProduct) {
        setProducts((prev) =>
          prev.map((p) => (p.id === data.product.id ? data.product : p))
        );
      } else {
        setProducts((prev) => [data.product, ...prev]);
      }
      setSessionUploadedUrls([]);
      setSessionUploadedVideos([]);
      setVideoDrafts([]);
      setIsProductModalOpen(false);
      router.refresh();
    } catch {
      setFormError('Network error saving product.');
    } finally {
      setSavingProduct(false);
    }
  };

  const handleToggleStock = async (p: Product) => {
    const res = await fetch(`/api/admin/products/${p.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ in_stock: !p.in_stock }),
    });
    const data = await res.json();
    if (res.ok && data.product) {
      setProducts((prev) =>
        prev.map((item) => (item.id === p.id ? data.product : item))
      );
    }
  };

  const handleDeleteProduct = async () => {
    if (!deletingProduct) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/admin/products/${deletingProduct.id}`, {
        method: 'DELETE',
      });
      if (res.ok) {
        setProducts((prev) => prev.filter((p) => p.id !== deletingProduct.id));
        setDeletingProduct(null);
      }
    } finally {
      setDeleting(false);
    }
  };

  const exportMarketingCsv = () => {
    const consented = filteredCustomers.filter((c) => c.marketing_consent);
    const header = ['Name', 'Phone', 'Email', 'City', 'State', 'Total Orders', 'Total Spent', 'Consent Timestamp'];
    const rows = consented.map((c) => [
      `"${c.name.replace(/"/g, '""')}"`,
      c.phone,
      c.email,
      `"${c.city}"`,
      `"${c.state}"`,
      c.total_orders,
      c.total_spent,
      c.consent_timestamp ?? '',
    ]);
    const csv = [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `chennai-gadgets-consented-customers-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
  };

  const handleSignOut = async () => {
    await fetch('/api/admin/logout', { method: 'POST' });
    router.push('/admin/login');
    router.refresh();
  };

  const TABS: Array<{ id: AdminTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'dashboard', label: 'Dashboard', icon: BarChart3 },
    { id: 'products', label: 'Products', icon: Package },
    { id: 'orders', label: 'Orders', icon: ShoppingBag },
    { id: 'customers', label: 'Customers', icon: Users },
    { id: 'reviews', label: 'Reviews', icon: MessageSquare },
    { id: 'banners', label: 'Banners', icon: Sparkles },
    { id: 'coupons', label: 'Coupons', icon: Tag },
    { id: 'pincodes', label: 'Pincodes', icon: MapPin },
    { id: 'settings', label: 'Settings', icon: Settings },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-rg-blush text-rg-rosewood">
      {/* Top Bar */}
      <header className="bg-white border-b border-rg-border sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <StoreLogo compact />
            <div className="hidden sm:block pl-3 border-l border-rg-border">
              <p className="text-sm font-extrabold text-rg-rosewood">Owner Admin</p>
              <p className="text-xs text-rg-muted-on-white">{ownerEmail}</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {alerts && (
              <button
                type="button"
                onClick={alerts.toggleSoundMute}
                title={
                  alerts.soundMuted
                    ? 'Order alert sound muted (tap to unmute)'
                    : 'Order alert sound active (tap once on page to enable browser sound)'
                }
                className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-rg-border text-xs font-semibold text-rg-rosewood hover:bg-rg-blush"
              >
                {alerts.soundMuted ? (
                  <VolumeX className="w-3.5 h-3.5 text-rg-muted" />
                ) : (
                  <Volume2 className="w-3.5 h-3.5 text-emerald-600" />
                )}
                <span className="hidden sm:inline">
                  {alerts.soundMuted ? 'Muted' : 'Sound ON'}
                </span>
              </button>
            )}
            <Link
              href="/"
              target="_blank"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-rg-border text-xs font-semibold text-rg-rosewood hover:bg-rg-blush"
            >
              <span>View Store</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </Link>
            <button
              type="button"
              onClick={handleSignOut}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-rg-tile hover:bg-rg-border/60 text-xs font-semibold text-rg-rosewood"
            >
              <LogOut className="w-4 h-4" />
              <span className="hidden sm:inline">Sign Out</span>
            </button>
          </div>
        </div>

        {/* Scrollable Mobile-Friendly Navigation Tabs */}
        <div className="border-t border-rg-border/60 bg-white">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 flex items-center gap-1.5 overflow-x-auto py-2">
            {TABS.map((tab) => {
              const active = activeTab === tab.id;
              const unseenOrdersBadge = tab.id === 'orders' ? (alerts?.unseenCount ?? 0) : 0;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-colors ${
                    active
                      ? 'bg-rg-primary text-white'
                      : 'text-rg-rosewood hover:bg-rg-tile'
                  }`}
                >
                  <tab.icon className="w-4 h-4" />
                  <span>{tab.label}</span>
                  {unseenOrdersBadge > 0 && (
                    <span className="ml-0.5 px-1.5 py-0.5 rounded-full bg-red-600 text-white text-[10px] font-extrabold leading-none">
                      {unseenOrdersBadge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 space-y-6">
        {bannerMsg && (
          <div
            className={`flex items-center justify-between rounded-xl px-4 py-3 text-xs sm:text-sm font-semibold ${
              bannerMsg.type === 'ok'
                ? 'bg-emerald-50 border border-emerald-200 text-emerald-800'
                : 'bg-red-50 border border-red-200 text-red-700'
            }`}
          >
            <span>{bannerMsg.text}</span>
            <button type="button" onClick={() => setBannerMsg(null)}>
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* 1. DASHBOARD */}
        {activeTab === 'dashboard' && (
          <div className="space-y-6">
            <h1 className="font-heading text-2xl font-bold text-rg-rosewood">Store Overview</h1>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="rounded-2xl bg-white border border-rg-border p-5">
                <p className="text-xs font-bold text-rg-muted-on-white">Total Revenue</p>
                <p className="text-2xl font-extrabold text-rg-accent mt-1">
                  {formatINR(metrics.revenue)}
                </p>
              </div>
              <div className="rounded-2xl bg-white border border-rg-border p-5">
                <p className="text-xs font-bold text-rg-muted-on-white">Total Orders</p>
                <p className="text-2xl font-extrabold text-rg-rosewood mt-1">
                  {metrics.totalOrders}
                </p>
              </div>
              <div className="rounded-2xl bg-white border border-rg-border p-5">
                <p className="text-xs font-bold text-rg-muted-on-white">Low / Out of Stock</p>
                <p className="text-2xl font-extrabold text-amber-600 mt-1">
                  {metrics.lowStockCount}
                </p>
              </div>
              <div className="rounded-2xl bg-white border border-rg-border p-5">
                <p className="text-xs font-bold text-rg-muted-on-white">Pending Reviews</p>
                <p className="text-2xl font-extrabold text-emerald-600 mt-1">
                  {metrics.pendingReviewsCount}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => {
                  setActiveTab('products');
                  openAddProduct();
                }}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-rg-primary hover:bg-rg-primary-hover text-white text-xs sm:text-sm font-bold"
              >
                <Plus className="w-4 h-4" />
                <span>Add Product</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('orders')}
                className="px-4 py-2.5 rounded-xl border border-rg-border bg-white text-xs sm:text-sm font-bold text-rg-rosewood"
              >
                Manage Orders ({orders.length})
              </button>
            </div>
          </div>
        )}

        {/* 2. PRODUCTS */}
        {activeTab === 'products' && (
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <h1 className="font-heading text-xl sm:text-2xl font-bold text-rg-rosewood">
                Products ({products.length})
              </h1>
              <div className="flex items-center gap-2.5">
                <div className="relative flex-1 sm:w-64">
                  <Search className="w-4 h-4 text-rg-muted-on-white absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="search"
                    value={productSearch}
                    onChange={(e) => setProductSearch(e.target.value)}
                    placeholder="Search products..."
                    className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-rg-border bg-white text-sm text-rg-rosewood"
                  />
                </div>
                <button
                  type="button"
                  onClick={openAddProduct}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-rg-primary hover:bg-rg-primary-hover text-white text-sm font-bold whitespace-nowrap"
                >
                  <Plus className="w-4 h-4" />
                  <span>Add Product</span>
                </button>
              </div>
            </div>

            <div className="rounded-2xl border border-rg-border bg-white divide-y divide-rg-border/70 overflow-hidden">
              {filteredProducts.map((p) => {
                const disc = calculateDiscountPercent(p.price, p.mrp);
                return (
                  <div
                    key={p.id}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="relative w-16 h-16 rounded-xl border border-rg-border bg-white shrink-0 p-1">
                        <Image
                          src={p.image_url}
                          alt={p.name}
                          fill
                          sizes="64px"
                          className="object-contain"
                        />
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-rg-rosewood line-clamp-2 sm:truncate">
                          {p.name}
                        </p>
                        <div className="flex items-center gap-2 mt-1 flex-wrap text-xs">
                          <span className="font-extrabold text-rg-accent">
                            {formatINR(p.price)}
                          </span>
                          {disc && p.mrp && (
                            <span className="text-rg-muted-on-white line-through">
                              {formatINR(p.mrp)}
                            </span>
                          )}
                          <span className="px-2 py-0.5 rounded-full bg-rg-tile text-rg-rosewood font-semibold">
                            {p.sub_category || p.category}
                          </span>
                          {p.is_placeholder && (
                            <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 font-semibold">
                              Placeholder
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 self-end sm:self-center">
                      <button
                        type="button"
                        onClick={() => handleToggleStock(p)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold ${
                          p.in_stock
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-red-50 text-red-700'
                        }`}
                      >
                        {p.in_stock ? 'In Stock' : 'Out of Stock'}
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditProduct(p)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-rg-border text-xs font-semibold text-rg-rosewood hover:bg-rg-blush"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                        <span>Edit</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeletingProduct(p)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-red-200 bg-red-50 text-xs font-semibold text-red-700"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Delete</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* 3. ORDERS */}
        {activeTab === 'orders' && (
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <h1 className="font-heading text-xl font-bold text-rg-rosewood">
                Orders ({filteredOrders.length} / {orders.length})
              </h1>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="search"
                  value={orderSearch}
                  onChange={(e) => {
                    setOrderSearch(e.target.value);
                    setOrdersPage(1);
                  }}
                  placeholder="Order ID, product, name, phone..."
                  className="sm:w-64 px-3.5 py-2 rounded-xl border border-rg-border bg-white text-sm text-rg-rosewood"
                />
                <button
                  type="button"
                  onClick={() => {
                    const headers = [
                      'Order Number',
                      'Date',
                      'Items',
                      'Customer',
                      'Phone',
                      'City',
                      'Pincode',
                      'Method',
                      'Payment Status',
                      'Order Status',
                      'Total (INR)',
                      'Tracking Number',
                    ];
                    const rows = filteredOrders.map((o) => [
                      o.order_number,
                      o.created_at.slice(0, 10),
                      (o.items || [])
                        .map((i) => `${i.name} x ${i.quantity}`)
                        .join('; '),
                      o.customer_name,
                      o.customer_phone,
                      o.city,
                      o.pincode,
                      isOnlinePaymentMethod(o.payment_method) ? 'online' : 'cod',
                      o.payment_status,
                      normalizeOrderStatus(o.order_status),
                      o.total_amount,
                      o.tracking_number || '',
                    ]);
                    const csv = [headers, ...rows]
                      .map((r) =>
                        r
                          .map((c) => `"${String(c ?? '').replace(/"/g, '""')}"`)
                          .join(',')
                      )
                      .join('\n');
                    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement('a');
                    a.href = url;
                    a.download = `chennai-gadgets-orders-${new Date().toISOString().slice(0, 10)}.csv`;
                    a.click();
                    URL.revokeObjectURL(url);
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-rg-border bg-white hover:bg-rg-tile text-xs font-bold text-rg-rosewood"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Export CSV</span>
                </button>
              </div>
            </div>

            {/* Order Filters */}
            <div className="rounded-2xl bg-white border border-rg-border p-3.5 grid grid-cols-2 sm:grid-cols-5 gap-2.5 text-xs">
              <select
                value={orderStatusFilter}
                onChange={(e) => {
                  setOrderStatusFilter(e.target.value);
                  setOrdersPage(1);
                }}
                className="px-3 py-2 rounded-xl border border-rg-border bg-rg-blush/40 font-semibold text-rg-rosewood"
              >
                <option value="all">All Order Statuses</option>
                {(['placed', 'confirmed', 'packed', 'shipped', 'delivered', 'cancelled'] as OrderStatus[]).map((s) => (
                  <option key={s} value={s}>
                    {ORDER_STATUS_LABELS[s]}
                  </option>
                ))}
              </select>

              <select
                value={orderPaymentMethodFilter}
                onChange={(e) => {
                  setOrderPaymentMethodFilter(e.target.value);
                  setOrdersPage(1);
                }}
                className="px-3 py-2 rounded-xl border border-rg-border bg-rg-blush/40 font-semibold text-rg-rosewood"
              >
                <option value="all">All Methods</option>
                <option value="online">Online (Razorpay)</option>
                <option value="cod">Cash on Delivery</option>
              </select>

              <select
                value={orderPaymentStatusFilter}
                onChange={(e) => {
                  setOrderPaymentStatusFilter(e.target.value);
                  setOrdersPage(1);
                }}
                className="px-3 py-2 rounded-xl border border-rg-border bg-rg-blush/40 font-semibold text-rg-rosewood"
              >
                <option value="all">All Payment Statuses</option>
                <option value="paid">Paid</option>
                <option value="cod_pending">COD Pending</option>
                <option value="cod_collected">COD Collected</option>
                <option value="pending">Pending</option>
                <option value="failed">Failed</option>
                <option value="refunded">Refunded</option>
              </select>

              <input
                type="date"
                value={orderDateFrom}
                onChange={(e) => {
                  setOrderDateFrom(e.target.value);
                  setOrdersPage(1);
                }}
                aria-label="From date"
                className="px-3 py-2 rounded-xl border border-rg-border bg-rg-blush/40 text-rg-rosewood"
              />
              <input
                type="date"
                value={orderDateTo}
                onChange={(e) => {
                  setOrderDateTo(e.target.value);
                  setOrdersPage(1);
                }}
                aria-label="To date"
                className="px-3 py-2 rounded-xl border border-rg-border bg-rg-blush/40 text-rg-rosewood"
              />
            </div>

            {filteredOrders.length === 0 ? (
              <div className="rounded-2xl bg-white border border-rg-border p-8 text-center text-sm text-rg-muted-on-white">
                No orders match the current filter.
              </div>
            ) : (
              <>
              <div className="space-y-3">
                {filteredOrders
                  .slice((ordersPage - 1) * 20, ordersPage * 20)
                  .map((ord) => {
                  const normStatus = normalizeOrderStatus(ord.order_status);
                  const isCodPending =
                    ord.payment_status === 'cod_pending' || ord.payment_status === 'cod';
                  const isUnseen = !ord.seen_at && isAlertableOrder(ord);
                  const isOnline = isOnlinePaymentMethod(ord.payment_method);

                  return (
                    <div
                      key={ord.id}
                      className={`rounded-2xl bg-white border p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3 ${
                        isUnseen ? 'border-red-300 ring-1 ring-red-200' : 'border-rg-border'
                      }`}
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          {isUnseen && (
                            <span
                              title="Unseen order"
                              className="w-2.5 h-2.5 rounded-full bg-red-600 animate-pulse shrink-0"
                            />
                          )}
                          <Link
                            href={`/admin/orders/${encodeURIComponent(ord.id)}?returnTo=${encodeURIComponent(ordersReturnUrl)}`}
                            onClick={rememberOrdersScroll}
                            className="font-mono font-extrabold text-sm text-rg-rosewood hover:text-rg-accent hover:underline"
                          >
                            {ord.order_number}
                          </Link>
                          {isUnseen && (
                            <span className="px-2 py-0.5 rounded-full bg-red-600 text-white text-[10px] font-extrabold">
                              NEW
                            </span>
                          )}
                          <span
                            className={`px-2 py-0.5 rounded-full text-[11px] font-bold uppercase ${
                              ord.payment_status === 'paid' ||
                              ord.payment_status === 'cod_collected'
                                ? 'bg-emerald-100 text-emerald-800'
                                : ord.payment_status === 'failed'
                                  ? 'bg-red-100 text-red-700'
                                  : 'bg-amber-100 text-amber-800'
                            }`}
                          >
                            {isOnline ? 'PAID' : 'COD'} · {ord.payment_status.replace('_', ' ')}
                          </span>
                          <span className="text-[11px] text-rg-muted-on-white">
                            {new Intl.DateTimeFormat('en-IN', {
                              day: '2-digit',
                              month: 'short',
                              hour: '2-digit',
                              minute: '2-digit',
                              timeZone: 'Asia/Kolkata',
                            }).format(new Date(ord.created_at))}{' '}
                            IST
                          </span>
                        </div>
                        <p className="text-xs font-semibold text-rg-rosewood">
                          {ord.customer_name} ({ord.customer_phone}) — {ord.city}, {ord.state} - {ord.pincode}
                        </p>
                        {Array.isArray(ord.items) && ord.items.length > 0 && (
                          <div className="flex flex-wrap items-center gap-2 pt-1">
                            {ord.items.slice(0, 2).map((item, idx) => (
                              <div
                                key={`${item.product_id}-${idx}`}
                                className="inline-flex items-center gap-1.5 rounded-lg bg-rg-blush/60 border border-rg-border/70 px-2 py-1 text-[11px]"
                              >
                                {item.image_url && (
                                  <div className="relative w-6 h-6 rounded bg-white border border-rg-border/50 shrink-0 overflow-hidden">
                                    <Image
                                      src={item.image_url}
                                      alt={item.name}
                                      fill
                                      sizes="24px"
                                      className="object-contain"
                                    />
                                  </div>
                                )}
                                <span className="font-semibold text-rg-rosewood max-w-[180px] truncate">
                                  {item.name}
                                </span>
                                <span className="font-extrabold text-rg-accent">
                                  × {item.quantity}
                                </span>
                              </div>
                            ))}
                            {ord.items.length > 2 && (
                              <span className="text-[11px] font-bold text-rg-muted-on-white">
                                +{ord.items.length - 2} more
                              </span>
                            )}
                          </div>
                        )}
                        <p className="text-xs text-rg-muted-on-white">
                          Total: <strong className="text-rg-accent">{formatINR(ord.total_amount)}</strong>
                          {ord.tracking_number ? ` · Tracking: ${ord.tracking_number}` : ''}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <Link
                          href={`/admin/orders/${encodeURIComponent(ord.id)}?returnTo=${encodeURIComponent(ordersReturnUrl)}`}
                          onClick={rememberOrdersScroll}
                          className="min-h-[38px] inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-rg-primary hover:bg-rg-primary-hover text-white text-xs font-bold"
                        >
                          <span>Open Order</span>
                        </Link>
                        {isCodPending && (
                          <button
                            type="button"
                            disabled={savingOrderId === ord.id}
                            onClick={async () => {
                              setSavingOrderId(ord.id);
                              try {
                                const data = await callStoreOps('updateOrderStatus', {
                                  id: ord.id,
                                  order_status: normStatus,
                                  payment_status: 'cod_collected',
                                });
                                setOrders((prev) =>
                                  prev.map((o) => (o.id === ord.id ? data.order : o))
                                );
                                setBannerMsg({
                                  type: 'ok',
                                  text: `${ord.order_number} marked COD Collected.`,
                                });
                              } catch (err) {
                                setBannerMsg({
                                  type: 'err',
                                  text: err instanceof Error ? err.message : 'Failed.',
                                });
                              } finally {
                                setSavingOrderId(null);
                              }
                            }}
                            className="px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold"
                          >
                            Mark COD Collected
                          </button>
                        )}

                        <select
                          value={normStatus}
                          disabled={savingOrderId === ord.id}
                          onChange={async (e) => {
                            const order_status = e.target.value as OrderStatus;
                            setSavingOrderId(ord.id);
                            try {
                              const data = await callStoreOps('updateOrderStatus', {
                                id: ord.id,
                                order_status,
                              });
                              setOrders((prev) =>
                                prev.map((o) => (o.id === ord.id ? data.order : o))
                              );
                              setBannerMsg({
                                type: 'ok',
                                text: `Order ${ord.order_number} marked ${ORDER_STATUS_LABELS[order_status]}.`,
                              });
                            } catch (err) {
                              setBannerMsg({
                                type: 'err',
                                text: err instanceof Error ? err.message : 'Failed.',
                              });
                            } finally {
                              setSavingOrderId(null);
                            }
                          }}
                          className="px-3 py-2 rounded-xl border border-rg-border bg-rg-blush text-xs font-bold text-rg-rosewood"
                        >
                          {(['placed', 'confirmed', 'packed', 'shipped', 'delivered', 'cancelled'] as OrderStatus[]).map((s) => (
                            <option key={s} value={s}>
                              {ORDER_STATUS_LABELS[s]}
                            </option>
                          ))}
                        </select>

                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await navigator.clipboard.writeText(
                                formatSellerShippingLabelText(ord)
                              );
                              setCopiedOrderLabelId(ord.id);
                              window.setTimeout(() => setCopiedOrderLabelId(null), 1800);
                            } catch {
                              // Clipboard blocked
                            }
                          }}
                          className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-rg-border bg-rg-blush hover:bg-rg-tile text-xs font-bold text-rg-rosewood"
                        >
                          {copiedOrderLabelId === ord.id ? (
                            <>
                              <Check className="w-3.5 h-3.5 text-emerald-700" />
                              <span>Copied Label</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5" />
                              <span>Copy Label</span>
                            </>
                          )}
                        </button>

                        <Link
                          href={`/admin/orders/${encodeURIComponent(ord.id)}/label`}
                          target="_blank"
                          className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-rg-primary hover:bg-rg-primary-hover text-white text-xs font-bold"
                        >
                          <Printer className="w-3.5 h-3.5" />
                          <span>Print Label</span>
                        </Link>

                        <button
                          type="button"
                          onClick={() => {
                            setSelectedOrder(ord);
                            setTrackingDraft(ord.tracking_number || '');
                          }}
                          className="px-3 py-2 rounded-xl border border-rg-border bg-white hover:bg-rg-tile text-xs font-bold text-rg-rosewood"
                        >
                          Details / Slip
                        </button>

                        <a
                          href={buildCustomerWhatsAppInvoiceHref(ord)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-rg-wa hover:bg-rg-wa-hover text-white text-xs font-bold"
                        >
                          <WhatsAppIcon className="w-3.5 h-3.5" />
                          <span>Invoice WA</span>
                        </a>
                      </div>
                    </div>
                  );
                })}
              </div>

              {filteredOrders.length > 20 && (
                <div className="flex items-center justify-between pt-2 text-xs font-bold">
                  <button
                    type="button"
                    disabled={ordersPage <= 1}
                    onClick={() => setOrdersPage((p) => Math.max(1, p - 1))}
                    className="px-3.5 py-2 rounded-xl border border-rg-border bg-white disabled:opacity-40"
                  >
                    Previous
                  </button>
                  <span className="text-rg-muted-on-white">
                    Page {ordersPage} of {Math.ceil(filteredOrders.length / 20)}
                  </span>
                  <button
                    type="button"
                    disabled={ordersPage * 20 >= filteredOrders.length}
                    onClick={() => setOrdersPage((p) => p + 1)}
                    className="px-3.5 py-2 rounded-xl border border-rg-border bg-white disabled:opacity-40"
                  >
                    Next
                  </button>
                </div>
              )}
              </>
            )}

            {/* Order Detail & Packing Slip Modal */}
            {selectedOrder && (
              <div
                role="dialog"
                aria-modal="true"
                className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50"
              >
                <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl bg-white border border-rg-border p-6 space-y-5 shadow-2xl">
                  <div className="flex items-start justify-between gap-3 border-b border-rg-border pb-3">
                    <div>
                      <p className="text-xs font-bold uppercase text-rg-muted-on-white">
                        Packing Slip &amp; Order Details
                      </p>
                      <h2 className="font-mono text-xl font-extrabold text-rg-rosewood">
                        {selectedOrder.order_number}
                      </h2>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSelectedOrder(null)}
                      className="p-2 rounded-full hover:bg-rg-tile text-rg-muted-on-white"
                    >
                      <X className="w-5 h-5" />
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs bg-rg-blush/50 rounded-xl p-4 border border-rg-border">
                    <div>
                      <p className="font-bold text-rg-rosewood mb-1">Ship To</p>
                      <p className="font-semibold">{selectedOrder.customer_name}</p>
                      <p>{selectedOrder.customer_phone}</p>
                      {selectedOrder.customer_email && <p>{selectedOrder.customer_email}</p>}
                      <p className="mt-1">
                        {selectedOrder.shipping_address}, {selectedOrder.city},{' '}
                        {selectedOrder.state} - {selectedOrder.pincode}
                      </p>
                    </div>
                    <div>
                      <p className="font-bold text-rg-rosewood mb-1">Payment &amp; Status</p>
                      <p>
                        Method:{' '}
                        <strong>
                          {isOnlinePaymentMethod(selectedOrder.payment_method)
                            ? 'Online (Razorpay)'
                            : 'Cash on Delivery'}
                        </strong>
                      </p>
                      <p>
                        Payment: <strong className="uppercase">{selectedOrder.payment_status}</strong>
                      </p>
                      {selectedOrder.razorpay_payment_id && (
                        <p className="font-mono text-[11px] break-all">
                          Payment ID: {selectedOrder.razorpay_payment_id}
                        </p>
                      )}
                      {selectedOrder.estimated_delivery_date && (
                        <p>ETA: {selectedOrder.estimated_delivery_date}</p>
                      )}
                    </div>
                  </div>

                  <div className="space-y-2 text-xs">
                    <p className="font-bold text-rg-rosewood">Items ({selectedOrder.items.length})</p>
                    <div className="border border-rg-border rounded-xl divide-y divide-rg-border">
                      {selectedOrder.items.map((item, idx) => (
                        <div key={idx} className="flex items-center justify-between gap-3 px-3.5 py-2.5">
                          <div className="flex items-center gap-2.5 min-w-0">
                            {item.image_url && (
                              <div className="relative w-10 h-10 rounded-lg bg-white border border-rg-border/60 shrink-0 overflow-hidden p-0.5">
                                <Image
                                  src={item.image_url}
                                  alt={item.name}
                                  fill
                                  sizes="40px"
                                  className="object-contain"
                                />
                              </div>
                            )}
                            <div className="min-w-0">
                              {item.product_id ? (
                                <Link
                                  href={`/product/${item.product_id}`}
                                  target="_blank"
                                  className="font-bold text-rg-rosewood hover:text-rg-accent hover:underline block truncate"
                                >
                                  {item.name}
                                </Link>
                              ) : (
                                <span className="font-bold text-rg-rosewood block truncate">
                                  {item.name}
                                </span>
                              )}
                              <span className="text-[11px] text-rg-muted-on-white">
                                {item.category ? `${item.category} · ` : ''}
                                {formatINR(item.price)} × <strong>{item.quantity}</strong>
                              </span>
                            </div>
                          </div>
                          <span className="font-bold shrink-0">{formatINR(item.price * item.quantity)}</span>
                        </div>
                      ))}
                    </div>
                    <div className="flex justify-between font-extrabold text-sm text-rg-accent pt-1">
                      <span>Order Total</span>
                      <span>{formatINR(selectedOrder.total_amount)}</span>
                    </div>
                  </div>

                  <div className="flex flex-col sm:flex-row gap-2 pt-2 border-t border-rg-border">
                    <input
                      type="text"
                      value={trackingDraft}
                      onChange={(e) => setTrackingDraft(e.target.value)}
                      placeholder="Courier tracking number (AWB / link)"
                      className="flex-1 px-3 py-2 rounded-xl border border-rg-border text-xs"
                    />
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          const data = await callStoreOps('updateOrderStatus', {
                            id: selectedOrder.id,
                            order_status: normalizeOrderStatus(selectedOrder.order_status),
                            tracking_number: trackingDraft,
                          });
                          setOrders((prev) =>
                            prev.map((o) => (o.id === selectedOrder.id ? data.order : o))
                          );
                          setSelectedOrder(data.order as OrderRecord);
                          setBannerMsg({ type: 'ok', text: 'Tracking number saved.' });
                        } catch (err) {
                          setBannerMsg({
                            type: 'err',
                            text: err instanceof Error ? err.message : 'Failed to save tracking.',
                          });
                        }
                      }}
                      className="px-4 py-2 rounded-xl bg-rg-primary hover:bg-rg-primary-hover text-white text-xs font-bold"
                    >
                      Save Tracking
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await navigator.clipboard.writeText(
                            formatSellerShippingLabelText(selectedOrder)
                          );
                          setCopiedOrderLabelId(selectedOrder.id);
                          window.setTimeout(() => setCopiedOrderLabelId(null), 1800);
                        } catch {
                          // Clipboard blocked
                        }
                      }}
                      className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-rg-tile hover:bg-rg-border text-xs font-bold text-rg-rosewood"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      <span>
                        {copiedOrderLabelId === selectedOrder.id ? 'Label Copied!' : 'Copy Shipping Label'}
                      </span>
                    </button>
                    <Link
                      href={`/admin/orders/${encodeURIComponent(selectedOrder.id)}/label`}
                      target="_blank"
                      className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl border border-rg-border bg-white hover:bg-rg-tile text-xs font-bold text-rg-rosewood"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      <span>Print Label</span>
                    </Link>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* 4. CUSTOMERS (DPDP Marketing Consent + CSV Export + WhatsApp Send Offer) */}
        {activeTab === 'customers' && (
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h1 className="font-heading text-xl font-bold text-rg-rosewood">
                  Customers ({filteredCustomers.length})
                </h1>
                <p className="text-xs text-rg-muted-on-white">
                  Only customers with explicit WhatsApp marketing consent are included in CSV exports.
                </p>
              </div>
              <button
                type="button"
                onClick={exportMarketingCsv}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-bold"
              >
                <Download className="w-4 h-4" />
                <span>Export Consented CSV</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <input
                type="search"
                value={custSearch}
                onChange={(e) => setCustSearch(e.target.value)}
                placeholder="Search name, phone, city..."
                className="px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-xs sm:text-sm"
              />
              <select
                value={custCity}
                onChange={(e) => setCustCity(e.target.value)}
                className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs sm:text-sm"
              >
                <option value="All">All Cities</option>
                {customerCities.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
              <label className="inline-flex items-center gap-2 text-xs font-bold text-rg-rosewood">
                <input
                  type="checkbox"
                  checked={custConsentOnly}
                  onChange={(e) => setCustConsentOnly(e.target.checked)}
                />
                <span>Consented Only</span>
              </label>
            </div>

            <div className="rounded-2xl bg-white border border-rg-border divide-y divide-rg-border/70">
              {filteredCustomers.length === 0 ? (
                <p className="p-8 text-center text-sm text-rg-muted-on-white">
                  No customers found.
                </p>
              ) : (
                filteredCustomers.map((c) => {
                  const offerMsg = `Hi ${c.name}, Chennai Gadgets has a special 25% OFF prepaid offer today! Shop here: https://chennai-gadgets.vercel.app`;
                  const sendOfferHref = `https://api.whatsapp.com/send?phone=91${c.phone}&text=${encodeURIComponent(offerMsg)}`;
                  return (
                    <div
                      key={c.id}
                      className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-sm font-bold text-rg-rosewood">
                            {c.name || 'Customer'}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              c.marketing_consent
                                ? 'bg-emerald-50 text-emerald-700'
                                : 'bg-rg-blush text-rg-muted-on-white'
                            }`}
                          >
                            {c.marketing_consent ? 'Consent: YES' : 'No Marketing Consent'}
                          </span>
                          {c.opted_out && (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-red-100 text-red-700">
                              Opted out
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-rg-muted-on-white">
                          {c.phone} {c.city ? `· ${c.city}` : ''} · Orders: {c.total_orders} · Spent: {formatINR(c.total_spent)}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 self-start sm:self-center">
                        <button
                          type="button"
                          onClick={async () => {
                            const nextOptOut = !Boolean(c.opted_out);
                            const res = await fetch('/api/admin/coupons', {
                              method: 'POST',
                              headers: { 'Content-Type': 'application/json' },
                              body: JSON.stringify({
                                action: 'setOptOut',
                                phone: c.phone,
                                optedOut: nextOptOut,
                              }),
                            });
                            if (res.ok) {
                              setCustomers((prev) =>
                                prev.map((x) =>
                                  x.id === c.id ? { ...x, opted_out: nextOptOut } : x
                                )
                              );
                              setBannerMsg({
                                type: 'ok',
                                text: nextOptOut
                                  ? `${c.phone} marked opted out from WhatsApp/SMS.`
                                  : `${c.phone} opt-out cleared.`,
                              });
                            }
                          }}
                          className="px-3 py-1.5 rounded-xl border border-rg-border bg-white hover:bg-rg-tile text-[11px] font-bold text-rg-rosewood"
                        >
                          {c.opted_out ? 'Re-enable Messages' : 'Mark Opted Out'}
                        </button>

                        {c.marketing_consent && !c.opted_out && (
                          <a
                            href={sendOfferHref}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rg-wa hover:bg-rg-wa-hover text-white text-xs font-bold"
                          >
                            <WhatsAppIcon className="w-4 h-4" />
                            <span>Send Offer</span>
                          </a>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}

        {/* 5. REVIEWS (with Product Name, Photos, Star Rating, Owner Edit & Delete) */}
        {activeTab === 'reviews' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h1 className="font-heading text-xl font-bold text-rg-rosewood">
                  Customer Reviews ({reviews.length})
                </h1>
                <p className="text-xs text-rg-muted-on-white">
                  Inspect customer star ratings and uploaded photos. Edit, hide, or delete any review anytime.
                </p>
              </div>
            </div>
            <div className="rounded-2xl bg-white border border-rg-border divide-y divide-rg-border/70">
              {reviews.length === 0 ? (
                <p className="p-8 text-center text-sm text-rg-muted-on-white">
                  No reviews submitted yet.
                </p>
              ) : (
                reviews.map((r) => {
                  const reviewProduct = products.find((p) => p.id === r.product_id);
                  const photos = parseReviewPhotoUrls(r.photo_url);
                  const isEditing = editingReviewId === r.id;

                  return (
                    <div key={r.id} className="p-4 space-y-3">
                      {isEditing ? (
                        <div className="rounded-xl border border-rg-border bg-rg-blush/50 p-3.5 space-y-3">
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            <input
                              type="text"
                              value={editRevName}
                              onChange={(e) => setEditRevName(e.target.value)}
                              placeholder="Customer Name"
                              className="px-3 py-2 rounded-xl border border-rg-border bg-white text-xs sm:text-sm"
                            />
                            <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-rg-border bg-white">
                              <span className="text-xs font-bold text-rg-muted-on-white">Rating:</span>
                              {[1, 2, 3, 4, 5].map((star) => (
                                <button
                                  key={star}
                                  type="button"
                                  onClick={() => setEditRevRating(star)}
                                  aria-label={`Set ${star} stars`}
                                >
                                  <Star
                                    className={`w-5 h-5 ${
                                      star <= editRevRating
                                        ? 'fill-amber-400 text-amber-400'
                                        : 'text-rg-border'
                                    }`}
                                  />
                                </button>
                              ))}
                            </div>
                          </div>

                          <textarea
                            rows={3}
                            value={editRevComment}
                            onChange={(e) => setEditRevComment(e.target.value)}
                            className="w-full px-3 py-2 rounded-xl border border-rg-border bg-white text-xs sm:text-sm"
                          />

                          {editRevPhotos.length > 0 && (
                            <div className="flex flex-wrap gap-2">
                              {editRevPhotos.map((src, idx) => (
                                <div
                                  key={`${r.id}-editp-${idx}`}
                                  className="relative w-14 h-14 rounded-lg overflow-hidden border border-rg-border bg-white"
                                >
                                  <Image
                                    src={src}
                                    alt={`Photo ${idx + 1}`}
                                    fill
                                    sizes="56px"
                                    className="object-cover"
                                  />
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setEditRevPhotos((prev) =>
                                        prev.filter((_, i) => i !== idx)
                                      )
                                    }
                                    aria-label="Remove review photo"
                                    className="absolute top-0.5 right-0.5 w-4 h-4 rounded-full bg-black/75 text-white flex items-center justify-center"
                                  >
                                    <X className="w-2.5 h-2.5" />
                                  </button>
                                </div>
                              ))}
                            </div>
                          )}

                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <label className="inline-flex items-center gap-2 text-xs font-bold text-rg-rosewood cursor-pointer">
                              <input
                                type="checkbox"
                                checked={editRevApproved}
                                onChange={(e) => setEditRevApproved(e.target.checked)}
                                className="accent-rg-accent"
                              />
                              <span>Visible on Storefront</span>
                            </label>
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => setEditingReviewId(null)}
                                className="px-3 py-1.5 rounded-xl border border-rg-border bg-white text-xs font-bold"
                              >
                                Cancel
                              </button>
                              <button
                                type="button"
                                disabled={savingReview}
                                onClick={async () => {
                                  setSavingReview(true);
                                  try {
                                    const data = await callStoreOps('updateReview', {
                                      id: r.id,
                                      customer_name: editRevName,
                                      rating: editRevRating,
                                      comment: editRevComment,
                                      photo_urls: editRevPhotos,
                                      is_approved: editRevApproved,
                                    });
                                    setReviews((prev) =>
                                      prev.map((x) => (x.id === r.id ? data.review : x))
                                    );
                                    setEditingReviewId(null);
                                    setBannerMsg({
                                      type: 'ok',
                                      text: 'Customer review updated.',
                                    });
                                  } catch (err) {
                                    setBannerMsg({
                                      type: 'err',
                                      text:
                                        err instanceof Error
                                          ? err.message
                                          : 'Could not update review.',
                                    });
                                  } finally {
                                    setSavingReview(false);
                                  }
                                }}
                                className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-xl bg-rg-primary hover:bg-rg-primary-hover text-white text-xs font-bold disabled:opacity-60"
                              >
                                {savingReview && (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                )}
                                <span>Save Review</span>
                              </button>
                            </div>
                          </div>
                        </div>
                      ) : (
                        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                          <div className="space-y-1.5 min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-sm font-bold text-rg-rosewood">
                                {r.customer_name}
                              </span>
                              <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-700 text-xs font-extrabold">
                                {r.rating}★
                              </span>
                              {reviewProduct && (
                                <span className="text-xs font-semibold text-rg-accent truncate max-w-xs">
                                  {reviewProduct.name}
                                </span>
                              )}
                            </div>
                            <p className="text-xs sm:text-sm text-rg-muted-on-white">
                              {r.comment}
                            </p>
                            {photos.length > 0 && (
                              <div className="flex flex-wrap gap-2 pt-1">
                                {photos.map((photoSrc, idx) => (
                                  <a
                                    key={`${r.id}-rp-${idx}`}
                                    href={photoSrc}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="relative w-14 h-14 rounded-lg overflow-hidden border border-rg-border bg-white block hover:ring-2 hover:ring-rg-accent"
                                  >
                                    <Image
                                      src={photoSrc}
                                      alt={`Review photo ${idx + 1}`}
                                      fill
                                      sizes="56px"
                                      className="object-cover"
                                    />
                                  </a>
                                ))}
                              </div>
                            )}
                          </div>
                          <div className="flex flex-wrap items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingReviewId(r.id);
                                setEditRevName(r.customer_name);
                                setEditRevRating(Number(r.rating) || 5);
                                setEditRevComment(r.comment);
                                setEditRevPhotos(photos);
                                setEditRevApproved(Boolean(r.is_approved));
                              }}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-rg-tile hover:bg-rg-border text-rg-rosewood text-xs font-bold"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                              <span>Edit</span>
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                const data = await callStoreOps('toggleReviewApproval', {
                                  id: r.id,
                                  is_approved: !r.is_approved,
                                });
                                setReviews((prev) =>
                                  prev.map((x) => (x.id === r.id ? data.review : x))
                                );
                              }}
                              className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-bold ${
                                r.is_approved
                                  ? 'bg-emerald-50 text-emerald-700'
                                  : 'bg-amber-50 text-amber-700'
                              }`}
                            >
                              <Check className="w-3.5 h-3.5" />
                              <span>{r.is_approved ? 'Visible' : 'Approve'}</span>
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                if (!window.confirm('Delete this customer review permanently?')) {
                                  return;
                                }
                                try {
                                  await callStoreOps('deleteReview', { id: r.id });
                                  setReviews((prev) => prev.filter((x) => x.id !== r.id));
                                  setBannerMsg({ type: 'ok', text: 'Customer review deleted.' });
                                } catch (err) {
                                  setBannerMsg({
                                    type: 'err',
                                    text:
                                      err instanceof Error
                                        ? err.message
                                        : 'Could not delete review.',
                                  });
                                }
                              }}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-red-50 hover:bg-red-100 text-red-700 text-xs font-bold"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>Delete</span>
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}

        {/* 6. BANNERS */}
        {activeTab === 'banners' && (
          <div className="space-y-5">
            <div className="flex items-center justify-between gap-3">
              <h1 className="font-heading text-xl font-bold text-rg-rosewood">Hero Banners</h1>
              <span
                className={`px-3 py-1 rounded-full text-xs font-extrabold ${
                  banners.length >= 6
                    ? 'bg-amber-100 text-amber-800'
                    : 'bg-rg-tile text-rg-accent'
                }`}
              >
                {banners.length}/6 slides
              </span>
            </div>

            {banners.length >= 6 && (
              <div className="rounded-xl bg-amber-50 border border-amber-200 px-4 py-3 text-xs font-semibold text-amber-800">
                Maximum 6 hero banner slides reached. Delete a slide below before adding a new one.
              </div>
            )}

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (banners.length >= 6) {
                  setBannerMsg({ type: 'err', text: 'Maximum 6 hero banner slides allowed.' });
                  return;
                }
                const data = await callStoreOps('saveBanner', {
                  title: bannerTitle,
                  subtitle: bannerSubtitle,
                  cta_text: bannerCta,
                  cta_href: bannerHref,
                  image_url: bannerImage || bannerSquareImage,
                  image_mobile_square: bannerSquareImage,
                  image_desktop: bannerDesktopImage || bannerSquareImage || bannerImage,
                  desktop_auto_generated: bannerDesktopAuto,
                  object_position: bannerFocalPoint,
                  sort_order: banners.length + 1,
                  is_active: true,
                });
                setBanners((prev) => [...prev, data.banner]);
                setBannerTitle('');
                setBannerSubtitle('');
                setBannerImage('');
                setBannerSquareImage('');
                setBannerDesktopImage('');
                setBannerDesktopAuto(false);
                setBannerFocalPoint('50% 45%');
                setBannerLowResWarn(null);
                setBannerSquareWarn(null);
                setBannerDesktopWarn(null);
                setBannerMsg({ type: 'ok', text: 'Hero banner added.' });
              }}
              className="rounded-2xl bg-white border border-slate-200 p-4 grid grid-cols-1 sm:grid-cols-2 gap-3"
            >
              <input
                type="text"
                required
                value={bannerTitle}
                onChange={(e) => setBannerTitle(e.target.value)}
                placeholder="Slide Title *"
                className="px-3 py-2 rounded-xl border border-slate-200 text-sm"
              />
              <input
                type="text"
                value={bannerSubtitle}
                onChange={(e) => setBannerSubtitle(e.target.value)}
                placeholder="Subtitle"
                className="px-3 py-2 rounded-xl border border-slate-200 text-sm"
              />
              <input
                type="text"
                value={bannerCta}
                onChange={(e) => setBannerCta(e.target.value)}
                placeholder="Button Text (e.g. Shop Now)"
                className="px-3 py-2 rounded-xl border border-slate-200 text-sm"
              />
              <input
                type="text"
                value={bannerHref}
                onChange={(e) => setBannerHref(e.target.value)}
                placeholder="Link (e.g. /women-watches/rose-gold-vintage-digital-watch)"
                className="px-3 py-2 rounded-xl border border-slate-200 text-sm"
              />
              <div className="sm:col-span-2 grid grid-cols-1 sm:grid-cols-3 gap-3">
                <input
                  type="text"
                  required={!bannerSquareImage}
                  value={bannerImage}
                  onChange={(e) => setBannerImage(e.target.value)}
                  placeholder="Mobile banner URL (4:5 fallback)"
                  className="px-3 py-2 rounded-xl border border-slate-200 text-sm"
                />
                <input
                  type="text"
                  value={bannerSquareImage}
                  onChange={(e) => setBannerSquareImage(e.target.value)}
                  placeholder="Mobile square URL (1:1, 1200×1200)"
                  className="px-3 py-2 rounded-xl border border-slate-200 text-sm"
                />
                <input
                  type="text"
                  value={bannerDesktopImage}
                  onChange={(e) => {
                    setBannerDesktopImage(e.target.value);
                    setBannerDesktopAuto(false);
                  }}
                  placeholder="Desktop banner URL (2:1, 1920×960)"
                  className="px-3 py-2 rounded-xl border border-slate-200 text-sm"
                />
              </div>

              {/* Focal point control for 4:5 -> 1:1 mobile crop */}
              <div className="sm:col-span-2 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rg-border bg-rg-blush/40 px-3 py-2">
                <span className="text-xs font-bold text-rg-rosewood">
                  Mobile Focal Point (if using 4:5 banner):{' '}
                  <span className="font-mono text-rg-accent">{bannerFocalPoint}</span>
                </span>
                <div className="flex items-center gap-1.5">
                  {[
                    { label: 'Top', val: '50% 20%' },
                    { label: 'Centre', val: '50% 45%' },
                    { label: 'Bottom', val: '50% 80%' },
                  ].map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => setBannerFocalPoint(preset.val)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors ${
                        bannerFocalPoint === preset.val
                          ? 'bg-rg-primary text-white'
                          : 'bg-white border border-rg-border text-rg-rosewood hover:border-rg-accent'
                      }`}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="sm:col-span-2 space-y-3">
                {bannerLowResWarn && (
                  <div className="flex items-start gap-2 rounded-xl bg-amber-50 border border-amber-200 p-2.5 text-xs font-semibold text-amber-800">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{bannerLowResWarn}</span>
                  </div>
                )}
                {bannerSquareWarn && (
                  <div className="flex items-start gap-2 rounded-xl bg-amber-50 border border-amber-200 p-2.5 text-xs font-semibold text-amber-800">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{bannerSquareWarn}</span>
                  </div>
                )}
                {bannerDesktopWarn && (
                  <div className="flex items-start gap-2 rounded-xl bg-amber-50 border border-amber-200 p-2.5 text-xs font-semibold text-amber-800">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{bannerDesktopWarn}</span>
                  </div>
                )}

                {(bannerImage || bannerSquareImage || bannerDesktopImage) && (
                  <div className="rounded-2xl border border-rg-border bg-rg-blush/50 p-3 grid grid-cols-1 sm:grid-cols-12 gap-4 items-center">
                    {(bannerSquareImage || bannerImage) && (
                      <div className="sm:col-span-4 space-y-1">
                        <p className="text-[11px] font-bold text-rg-rosewood">
                          Mobile 1:1 Preview {bannerSquareImage ? '(Square 1200×1200)' : '(Tap to set focal point)'}
                        </p>
                        <div
                          onClick={(e) => {
                            if (bannerSquareImage) return;
                            const rect = e.currentTarget.getBoundingClientRect();
                            const x = Math.round(((e.clientX - rect.left) / rect.width) * 100);
                            const y = Math.round(((e.clientY - rect.top) / rect.height) * 100);
                            setBannerFocalPoint(`${Math.max(0, Math.min(100, x))}% ${Math.max(0, Math.min(100, y))}%`);
                          }}
                          className={`relative w-full max-w-[180px] aspect-square overflow-hidden bg-slate-900/5 ${
                            !bannerSquareImage ? 'cursor-crosshair' : ''
                          }`}
                        >
                          <Image
                            src={bannerSquareImage || bannerImage}
                            alt="Mobile 1:1 preview"
                            fill
                            sizes="180px"
                            style={{ objectPosition: bannerFocalPoint }}
                            className="object-cover"
                          />
                        </div>
                      </div>
                    )}
                    {bannerDesktopImage && (
                      <div className="sm:col-span-8 space-y-1">
                        <div className="flex items-center gap-2">
                          <p className="text-[11px] font-bold text-rg-rosewood">
                            Desktop Preview (2:1 edge-to-edge)
                          </p>
                          {bannerDesktopAuto && (
                            <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 text-[10px] font-bold">
                              auto-generated
                            </span>
                          )}
                        </div>
                        <div className="relative w-full aspect-[2/1] overflow-hidden rounded-b-xl bg-slate-900/5">
                          <Image
                            src={bannerDesktopImage}
                            alt="Desktop 2:1 preview"
                            fill
                            sizes="420px"
                            className="object-cover object-center"
                          />
                        </div>
                      </div>
                    )}
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-4">
                    <label className="cursor-pointer inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700">
                      <input
                        type="file"
                        accept="image/*"
                        className="sr-only"
                        disabled={uploadingSquareBannerImg}
                        onChange={async (e) => {
                          const f = e.target.files?.[0];
                          e.target.value = '';
                          if (!f) return;
                          setUploadingSquareBannerImg(true);
                          try {
                            setBannerSquareImage(await uploadSquareHeroBannerImage(f));
                          } catch (err) {
                            setBannerMsg({
                              type: 'err',
                              text: err instanceof Error ? err.message : 'Upload failed.',
                            });
                          } finally {
                            setUploadingSquareBannerImg(false);
                          }
                        }}
                      />
                      {uploadingSquareBannerImg ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          <span>Uploading 1:1 (1200×1200)...</span>
                        </>
                      ) : (
                        <span>+ Mobile banner (square 1:1, 1200 × 1200)</span>
                      )}
                    </label>

                    <label className="cursor-pointer inline-flex items-center gap-1.5 text-xs font-bold text-rg-accent">
                      <input
                        type="file"
                        accept="image/*"
                        className="sr-only"
                        disabled={uploadingBannerImg}
                        onChange={async (e) => {
                          const f = e.target.files?.[0];
                          e.target.value = '';
                          if (!f) return;
                          setUploadingBannerImg(true);
                          try {
                            setBannerImage(await uploadHeroBannerImage(f));
                          } catch (err) {
                            setBannerMsg({
                              type: 'err',
                              text: err instanceof Error ? err.message : 'Upload failed.',
                            });
                          } finally {
                            setUploadingBannerImg(false);
                          }
                        }}
                      />
                      {uploadingBannerImg ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          <span>Uploading mobile 4:5...</span>
                        </>
                      ) : (
                        <span>+ Mobile fallback (4:5, 1296 × 1620)</span>
                      )}
                    </label>

                    <label className="cursor-pointer inline-flex items-center gap-1.5 text-xs font-bold text-rg-primary">
                      <input
                        type="file"
                        accept="image/*"
                        className="sr-only"
                        disabled={uploadingDesktopBannerImg}
                        onChange={async (e) => {
                          const f = e.target.files?.[0];
                          e.target.value = '';
                          if (!f) return;
                          setUploadingDesktopBannerImg(true);
                          try {
                            setBannerDesktopImage(await uploadDesktopHeroBannerImage(f));
                          } catch (err) {
                            setBannerMsg({
                              type: 'err',
                              text: err instanceof Error ? err.message : 'Upload failed.',
                            });
                          } finally {
                            setUploadingDesktopBannerImg(false);
                          }
                        }}
                      />
                      {uploadingDesktopBannerImg ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          <span>Uploading desktop 2:1...</span>
                        </>
                      ) : (
                        <span>+ Desktop banner (2:1, 1920 × 960)</span>
                      )}
                    </label>
                  </div>

                  <button
                    type="submit"
                    disabled={
                      banners.length >= 6 ||
                      uploadingBannerImg ||
                      uploadingSquareBannerImg ||
                      uploadingDesktopBannerImg
                    }
                    className="px-4 py-2 rounded-xl bg-rg-primary hover:bg-rg-primary-hover disabled:opacity-50 text-white text-xs font-bold"
                  >
                    Save Banner
                  </button>
                </div>
              </div>
            </form>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {banners.map((b, idx) => (
                <div
                  key={b.id}
                  className="rounded-2xl bg-white border border-rg-border p-4 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="relative w-16 aspect-[4/5] rounded-[12px] border border-rg-border bg-white overflow-hidden shrink-0">
                      <Image
                        src={b.image_url}
                        alt={b.title}
                        fill
                        sizes="64px"
                        className="object-contain object-center"
                      />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-rg-accent">Slide #{idx + 1}</p>
                      <p className="text-sm font-bold text-rg-rosewood truncate">{b.title}</p>
                      <p className="text-xs text-rg-muted-on-white truncate">{b.cta_href}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      disabled={idx === 0}
                      aria-label="Move slide up"
                      onClick={async () => {
                        const next = [...banners];
                        [next[idx - 1], next[idx]] = [next[idx], next[idx - 1]];
                        setBanners(next);
                        if (!next.some((x) => x.id.startsWith('default-'))) {
                          await callStoreOps('reorderBanners', {
                            orderedIds: next.map((x) => x.id),
                          });
                        }
                      }}
                      className="p-2 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-30"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === banners.length - 1}
                      aria-label="Move slide down"
                      onClick={async () => {
                        const next = [...banners];
                        [next[idx], next[idx + 1]] = [next[idx + 1], next[idx]];
                        setBanners(next);
                        if (!next.some((x) => x.id.startsWith('default-'))) {
                          await callStoreOps('reorderBanners', {
                            orderedIds: next.map((x) => x.id),
                          });
                        }
                      }}
                      className="p-2 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-30"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    {!b.id.startsWith('default-') && (
                      <button
                        type="button"
                        onClick={async () => {
                          await callStoreOps('deleteBanner', { id: b.id });
                          setBanners((prev) => prev.filter((x) => x.id !== b.id));
                        }}
                        className="px-2.5 py-1.5 rounded-lg bg-red-50 text-red-700 text-xs font-bold ml-1"
                      >
                        Delete
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* 7. COUPONS */}
        {activeTab === 'coupons' && (
          <AdminCouponsManager
            initialCoupons={coupons}
            onBanner={setBannerMsg}
          />
        )}

        {/* 8. PINCODES */}
        {activeTab === 'pincodes' && (
          <div className="space-y-5">
            <h1 className="font-heading text-xl font-bold text-rg-rosewood">Serviceable Pincodes</h1>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const data = await callStoreOps('savePincode', {
                  pincode: pinCode,
                  city: pinCity,
                  state: pinState,
                  delivery_days: Number(pinDays),
                  cod_available: pinCod,
                });
                setPincodes((prev) => [
                  data.pincode,
                  ...prev.filter((p) => p.pincode !== data.pincode.pincode),
                ]);
                setPinCode('');
                setBannerMsg({ type: 'ok', text: `Pincode ${data.pincode.pincode} saved.` });
              }}
              className="rounded-2xl bg-white border border-rg-border p-4 grid grid-cols-2 sm:grid-cols-6 gap-3 items-center"
            >
              <input
                type="text"
                required
                maxLength={6}
                value={pinCode}
                onChange={(e) => setPinCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="Pincode"
                className="px-3 py-2 rounded-xl border border-rg-border text-xs"
              />
              <input
                type="text"
                value={pinCity}
                onChange={(e) => setPinCity(e.target.value)}
                placeholder="City"
                className="px-3 py-2 rounded-xl border border-rg-border text-xs"
              />
              <input
                type="text"
                value={pinState}
                onChange={(e) => setPinState(e.target.value)}
                placeholder="State"
                className="px-3 py-2 rounded-xl border border-rg-border text-xs"
              />
              <input
                type="number"
                min={1}
                value={pinDays}
                onChange={(e) => setPinDays(e.target.value)}
                placeholder="Days"
                className="px-3 py-2 rounded-xl border border-rg-border text-xs"
              />
              <label className="flex items-center gap-1.5 text-xs font-bold text-rg-rosewood">
                <input
                  type="checkbox"
                  checked={pinCod}
                  onChange={(e) => setPinCod(e.target.checked)}
                />
                <span>COD</span>
              </label>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-rg-primary hover:bg-rg-primary-hover text-white text-xs font-bold"
              >
                Save Pincode
              </button>
            </form>

            <div className="rounded-2xl bg-white border border-rg-border divide-y divide-rg-border/70">
              {pincodes.map((p) => (
                <div key={p.pincode} className="p-4 flex items-center justify-between text-xs sm:text-sm">
                  <div>
                    <span className="font-mono font-bold text-rg-rosewood">{p.pincode}</span>
                    <span className="ml-2 text-rg-muted-on-white">
                      {p.city}, {p.state} · {p.delivery_days} days · {p.cod_available ? 'COD Yes' : 'Prepaid Only'}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      await callStoreOps('deletePincode', { pincode: p.pincode });
                      setPincodes((prev) => prev.filter((x) => x.pincode !== p.pincode));
                    }}
                    className="px-3 py-1 rounded-lg bg-red-50 text-red-700 text-xs font-bold"
                  >
                    Remove
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* 9. SETTINGS & POLICIES */}
        {activeTab === 'settings' && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setSavingSettings(true);
              try {
                const parsedOwnerEmails = ownerEmailsText
                  .split(/[\n,]+/)
                  .map((s) => s.trim())
                  .filter(Boolean);
                const payload = {
                  ...settings,
                  announcements: announcementsText
                    .split('\n')
                    .map((s) => s.trim())
                    .filter(Boolean),
                  policies: policiesDraft,
                  notification_settings: {
                    email_enabled: settings.notification_settings?.email_enabled ?? true,
                    owner_emails:
                      parsedOwnerEmails.length > 0
                        ? parsedOwnerEmails
                        : ['chennaigadgets4u@gmail.com'],
                    live_alerts_enabled:
                      settings.notification_settings?.live_alerts_enabled ?? true,
                    push_enabled: settings.notification_settings?.push_enabled ?? true,
                    telegram_enabled:
                      settings.notification_settings?.telegram_enabled ?? true,
                  },
                  post_purchase_coupon_settings: {
                    ...DEFAULT_STORE_SETTINGS.post_purchase_coupon_settings!,
                    ...(settings.post_purchase_coupon_settings ?? {}),
                  },
                };
                const data = await callStoreOps('saveSettings', payload);
                setSettings(data.settings);
                setBannerMsg({ type: 'ok', text: 'Store settings and policies saved.' });
              } catch (err) {
                setBannerMsg({
                  type: 'err',
                  text: err instanceof Error ? err.message : 'Failed to save settings.',
                });
              } finally {
                setSavingSettings(false);
              }
            }}
            className="space-y-6"
          >
            <h1 className="font-heading text-xl font-bold text-rg-rosewood">
              Store Settings &amp; Policies
            </h1>

            <div className="rounded-2xl bg-white border border-rg-border p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-heading text-base font-bold text-rg-rosewood">
                    Settings &rsaquo; Payments, Discounts &amp; Delivery Rules
                  </h2>
                  <p className="text-xs text-rg-muted-on-white">
                    Configure Prepaid discount %, delivery fee, Cash on Delivery limits, and serviceable pincodes.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab('pincodes')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-rg-tile text-rg-accent text-xs font-bold"
                >
                  <MapPin className="w-3.5 h-3.5" />
                  <span>Manage COD Pincodes</span>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-bold text-rg-rosewood mb-1">
                    Prepaid Discount %
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={90}
                    value={settings.prepaid_discount_percent}
                    onChange={(e) =>
                      setSettings((s) => ({
                        ...s,
                        prepaid_discount_percent: Number(e.target.value),
                      }))
                    }
                    className="w-full px-3 py-2 rounded-xl border border-rg-border text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-rg-rosewood mb-1">
                    Max Prepaid Discount (₹, optional)
                  </label>
                  <input
                    type="number"
                    value={settings.prepaid_max_discount ?? ''}
                    onChange={(e) =>
                      setSettings((s) => ({
                        ...s,
                        prepaid_max_discount: e.target.value ? Number(e.target.value) : null,
                      }))
                    }
                    placeholder="No cap"
                    className="w-full px-3 py-2 rounded-xl border border-rg-border text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-rg-rosewood mb-1">
                    Shipping charge (₹)
                  </label>
                  <input
                    type="number"
                    value={settings.shipping_charge}
                    onChange={(e) =>
                      setSettings((s) => ({ ...s, shipping_charge: Number(e.target.value) }))
                    }
                    className="w-full px-3 py-2 rounded-xl border border-rg-border text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-rg-rosewood mb-1">
                    Free shipping above (₹)
                  </label>
                  <input
                    type="number"
                    value={settings.free_shipping_limit}
                    onChange={(e) =>
                      setSettings((s) => ({ ...s, free_shipping_limit: Number(e.target.value) }))
                    }
                    className="w-full px-3 py-2 rounded-xl border border-rg-border text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-rg-rosewood mb-1">
                    Max COD Order Value (₹, optional)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={settings.cod_max_order_value ?? ''}
                    onChange={(e) =>
                      setSettings((s) => ({
                        ...s,
                        cod_max_order_value: e.target.value ? Number(e.target.value) : null,
                      }))
                    }
                    placeholder="e.g. 5000 (blank = unlimited)"
                    className="w-full px-3 py-2 rounded-xl border border-rg-border text-sm"
                  />
                </div>
                <div className="flex flex-wrap items-end gap-5 pb-1">
                  <label className="flex items-center gap-2 text-xs font-bold text-rg-rosewood cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(settings.online_payment_enabled)}
                      onChange={(e) =>
                        setSettings((s) => ({
                          ...s,
                          online_payment_enabled: e.target.checked,
                        }))
                      }
                      className="rounded border-rg-border accent-emerald-600"
                    />
                    <span>Online payment enabled (Razorpay)</span>
                  </label>
                  <label className="flex items-center gap-2 text-xs font-bold text-rg-rosewood cursor-pointer">
                    <input
                      type="checkbox"
                      checked={settings.cod_enabled ?? true}
                      onChange={(e) =>
                        setSettings((s) => ({ ...s, cod_enabled: e.target.checked }))
                      }
                      className="rounded border-rg-border accent-rg-accent"
                    />
                    <span>Cash on Delivery (COD) Enabled</span>
                  </label>
                </div>
              </div>
            </div>

            <div className="rounded-2xl bg-white border border-rg-border p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-bold text-rg-rosewood mb-1">
                  WhatsApp Enquiry Number
                </label>
                <input
                  type="text"
                  value={settings.whatsapp_number}
                  onChange={(e) =>
                    setSettings((s) => ({ ...s, whatsapp_number: e.target.value }))
                  }
                  className="w-full px-3 py-2 rounded-xl border border-rg-border text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-rg-rosewood mb-1">
                  Support Email
                </label>
                <input
                  type="email"
                  value={settings.support_email}
                  onChange={(e) =>
                    setSettings((s) => ({ ...s, support_email: e.target.value }))
                  }
                  className="w-full px-3 py-2 rounded-xl border border-rg-border text-sm"
                />
              </div>
              <div className="sm:col-span-2 lg:col-span-3">
                <label className="block text-xs font-bold text-rg-rosewood mb-1">
                  Shop Address
                </label>
                <input
                  type="text"
                  value={settings.shop_address}
                  onChange={(e) =>
                    setSettings((s) => ({ ...s, shop_address: e.target.value }))
                  }
                  className="w-full px-3 py-2 rounded-xl border border-rg-border text-sm"
                />
              </div>
              <div className="sm:col-span-2 lg:col-span-3">
                <label className="block text-xs font-bold text-rg-rosewood mb-1">
                  Top Announcement Bar Lines (one per line)
                </label>
                <textarea
                  rows={3}
                  value={announcementsText}
                  onChange={(e) => setAnnouncementsText(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-rg-border text-sm"
                />
              </div>
            </div>

            {/* Settings > Video Storage Usage */}
            {(() => {
              const totalVideoStorageBytes = products.reduce(
                (sum, p) =>
                  sum +
                  (p.videos ?? []).reduce(
                    (vs, v) => vs + (Number(v.size_bytes) || 0),
                    0
                  ),
                0
              );
              const totalVideoStorageMb = totalVideoStorageBytes / (1024 * 1024);
              const nearStorageCap = totalVideoStorageMb > VIDEO_STORAGE_WARNING_MB;
              return (
                <div className="rounded-2xl bg-white border border-rg-border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <p className="text-sm font-bold text-rg-rosewood">
                      Video storage used: {totalVideoStorageMb.toFixed(1)} MB
                    </p>
                    <p className="text-xs text-rg-muted-on-white">
                      Total size of uploaded product videos stored in Supabase Storage (product-videos bucket).
                    </p>
                  </div>
                  {nearStorageCap && (
                    <div className="inline-flex items-center gap-1.5 rounded-xl bg-amber-50 border border-amber-300 px-3 py-2 text-xs font-bold text-amber-800">
                      <AlertTriangle className="w-4 h-4 shrink-0" />
                      <span>Supabase free plan has about 1 GB of storage</span>
                    </div>
                  )}
                </div>
              );
            })()}

            {/* Settings > Notifications */}
            <div className="rounded-2xl bg-white border border-rg-border p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-heading text-base font-bold text-rg-rosewood inline-flex items-center gap-2">
                    <Bell className="w-4 h-4 text-rg-accent" />
                    <span>Settings &rsaquo; Notifications (Seller Alerts)</span>
                  </h2>
                  <p className="text-xs text-rg-muted-on-white mt-0.5">
                    Choose how you receive instant alerts for verified paid online orders and COD orders.
                  </p>
                </div>
                {notifBackendStatus && (
                  <div className="flex flex-wrap gap-1.5 text-[10px] font-bold">
                    <span
                      className={`px-2 py-0.5 rounded-full ${
                        notifBackendStatus.emailConfigured
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      Email: {notifBackendStatus.emailConfigured ? 'Ready' : 'Needs SMTP or RESEND_API_KEY'}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full ${
                        notifBackendStatus.vapidConfigured
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      Push: {notifBackendStatus.subscriptionCount} device(s)
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full ${
                        notifBackendStatus.telegramConfigured
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-rg-tile text-rg-muted-on-white'
                      }`}
                    >
                      Telegram: {notifBackendStatus.telegramConfigured ? 'Ready' : 'Optional'}
                    </span>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs font-bold text-rg-rosewood">
                <label className="flex items-center gap-2 rounded-xl border border-rg-border p-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settings.notification_settings?.email_enabled ?? true}
                    onChange={(e) =>
                      setSettings((s) => ({
                        ...s,
                        notification_settings: {
                          email_enabled: e.target.checked,
                          owner_emails:
                            s.notification_settings?.owner_emails ?? ['chennaigadgets4u@gmail.com'],
                          live_alerts_enabled:
                            s.notification_settings?.live_alerts_enabled ?? true,
                          push_enabled: s.notification_settings?.push_enabled ?? true,
                          telegram_enabled:
                            s.notification_settings?.telegram_enabled ?? true,
                        },
                      }))
                    }
                    className="accent-rg-accent"
                  />
                  <span>Email Alerts</span>
                </label>

                <label className="flex items-center gap-2 rounded-xl border border-rg-border p-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settings.notification_settings?.live_alerts_enabled ?? true}
                    onChange={(e) =>
                      setSettings((s) => ({
                        ...s,
                        notification_settings: {
                          email_enabled: s.notification_settings?.email_enabled ?? true,
                          owner_emails:
                            s.notification_settings?.owner_emails ?? ['chennaigadgets4u@gmail.com'],
                          live_alerts_enabled: e.target.checked,
                          push_enabled: s.notification_settings?.push_enabled ?? true,
                          telegram_enabled:
                            s.notification_settings?.telegram_enabled ?? true,
                        },
                      }))
                    }
                    className="accent-rg-accent"
                  />
                  <span>Admin Live Alerts</span>
                </label>

                <label className="flex items-center gap-2 rounded-xl border border-rg-border p-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settings.notification_settings?.push_enabled ?? true}
                    onChange={(e) =>
                      setSettings((s) => ({
                        ...s,
                        notification_settings: {
                          email_enabled: s.notification_settings?.email_enabled ?? true,
                          owner_emails:
                            s.notification_settings?.owner_emails ?? ['chennaigadgets4u@gmail.com'],
                          live_alerts_enabled:
                            s.notification_settings?.live_alerts_enabled ?? true,
                          push_enabled: e.target.checked,
                          telegram_enabled:
                            s.notification_settings?.telegram_enabled ?? true,
                        },
                      }))
                    }
                    className="accent-rg-accent"
                  />
                  <span>Phone Web Push</span>
                </label>

                <label className="flex items-center gap-2 rounded-xl border border-rg-border p-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settings.notification_settings?.telegram_enabled ?? true}
                    onChange={(e) =>
                      setSettings((s) => ({
                        ...s,
                        notification_settings: {
                          email_enabled: s.notification_settings?.email_enabled ?? true,
                          owner_emails:
                            s.notification_settings?.owner_emails ?? ['chennaigadgets4u@gmail.com'],
                          live_alerts_enabled:
                            s.notification_settings?.live_alerts_enabled ?? true,
                          push_enabled: s.notification_settings?.push_enabled ?? true,
                          telegram_enabled: e.target.checked,
                        },
                      }))
                    }
                    className="accent-rg-accent"
                  />
                  <span>Telegram Alert</span>
                </label>
              </div>

              <div>
                <label className="block text-xs font-bold text-rg-rosewood mb-1">
                  Owner Notification Email Addresses (comma-separated)
                </label>
                <input
                  type="text"
                  value={ownerEmailsText}
                  onChange={(e) => setOwnerEmailsText(e.target.value)}
                  placeholder="chennaigadgets4u@gmail.com"
                  className="w-full px-3 py-2 rounded-xl border border-rg-border text-sm"
                />
              </div>

              {/* Phone Push Enable & Test */}
              <div className="rounded-xl bg-rg-blush/70 border border-rg-border p-4 space-y-3">
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    disabled={enablingPush}
                    onClick={async () => {
                      setEnablingPush(true);
                      try {
                        if (
                          typeof window === 'undefined' ||
                          !('serviceWorker' in navigator) ||
                          !('PushManager' in window) ||
                          !('Notification' in window)
                        ) {
                          throw new Error(
                            'Web Push is not supported in this browser. On iPhone, add this Admin page to your Home Screen from Safari first.'
                          );
                        }
                        const perm = await Notification.requestPermission();
                        if (perm !== 'granted') {
                          throw new Error('Notification permission denied in browser settings.');
                        }
                        const vapidKey =
                          notifBackendStatus?.vapidPublicKey ||
                          process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ||
                          '';
                        if (!vapidKey) {
                          throw new Error(
                            'VAPID public key is not set yet (NEXT_PUBLIC_VAPID_PUBLIC_KEY).'
                          );
                        }
                        const reg = await navigator.serviceWorker.register('/sw-admin.js', {
                          scope: '/admin/',
                        });
                        await navigator.serviceWorker.ready;

                        const padding = '='.repeat((4 - (vapidKey.length % 4)) % 4);
                        const base64 = (vapidKey + padding)
                          .replace(/-/g, '+')
                          .replace(/_/g, '/');
                        const rawData = window.atob(base64);
                        const appKey = new Uint8Array(rawData.length);
                        for (let i = 0; i < rawData.length; i += 1) {
                          appKey[i] = rawData.charCodeAt(i);
                        }

                        const sub = await reg.pushManager.subscribe({
                          userVisibleOnly: true,
                          applicationServerKey: appKey,
                        });
                        const res = await fetch('/api/admin/push-subscriptions', {
                          method: 'POST',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify(sub.toJSON()),
                        });
                        const data = await res.json();
                        if (!res.ok) throw new Error(data.error || 'Failed to save push subscription.');
                        setNotifBackendStatus((prev) =>
                          prev
                            ? { ...prev, subscriptionCount: data.subscriptionCount ?? prev.subscriptionCount + 1 }
                            : prev
                        );
                        setBannerMsg({
                          type: 'ok',
                          text: 'Phone notifications enabled for this device!',
                        });
                      } catch (err) {
                        setBannerMsg({
                          type: 'err',
                          text: err instanceof Error ? err.message : 'Unable to enable push.',
                        });
                      } finally {
                        setEnablingPush(false);
                      }
                    }}
                    className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rg-primary hover:bg-rg-primary-hover text-white text-xs font-bold"
                  >
                    {enablingPush ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Bell className="w-4 h-4" />
                    )}
                    <span>Enable notifications on this phone</span>
                  </button>

                  <button
                    type="button"
                    disabled={sendingTestPush}
                    onClick={async () => {
                      setSendingTestPush(true);
                      try {
                        const res = await fetch('/api/admin/push-subscriptions', {
                          method: 'PUT',
                        });
                        const data = await res.json();
                        if (!res.ok) throw new Error(data.error || 'Test notification failed.');
                        setBannerMsg({
                          type: 'ok',
                          text: `Test push sent to ${data.sent} device(s)!`,
                        });
                      } catch (err) {
                        setBannerMsg({
                          type: 'err',
                          text: err instanceof Error ? err.message : 'Test push failed.',
                        });
                      } finally {
                        setSendingTestPush(false);
                      }
                    }}
                    className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-rg-border bg-white hover:bg-rg-tile text-rg-rosewood text-xs font-bold"
                  >
                    {sendingTestPush && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>Send test notification</span>
                  </button>
                </div>

                <p className="text-[11px] text-rg-muted-on-white leading-relaxed">
                  <strong>Install as Seller App:</strong> On iPhone: open in Safari, tap Share, Add to Home Screen, then enable notifications. On Android: Install app, then enable notifications.
                </p>
              </div>
            </div>

            {/* Settings > Coupons (Post-Purchase Reward Coupons & Messaging) */}
            {(() => {
              const cpCfg = {
                ...DEFAULT_STORE_SETTINGS.post_purchase_coupon_settings!,
                ...(settings.post_purchase_coupon_settings ?? {}),
              };
              const updateCpCfg = (
                patch: Partial<typeof cpCfg>
              ) =>
                setSettings((s) => ({
                  ...s,
                  post_purchase_coupon_settings: {
                    ...DEFAULT_STORE_SETTINGS.post_purchase_coupon_settings!,
                    ...(s.post_purchase_coupon_settings ?? {}),
                    ...patch,
                  },
                }));
              return (
                <div className="rounded-2xl bg-white border border-rg-border p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h2 className="font-heading text-base font-bold text-rg-rosewood">
                        Settings &rsaquo; Coupons (Post-Purchase Rewards)
                      </h2>
                      <p className="text-xs text-rg-muted-on-white mt-0.5">
                        Automatically issue a personal mobile-locked coupon for qualifying orders and deliver via WhatsApp / SMS.
                      </p>
                    </div>
                    <label className="inline-flex items-center gap-2 text-xs font-extrabold text-rg-rosewood cursor-pointer">
                      <input
                        type="checkbox"
                        checked={cpCfg.enabled}
                        onChange={(e) => updateCpCfg({ enabled: e.target.checked })}
                        className="rounded border-rg-border accent-rg-accent"
                      />
                      <span>Enable Post-Purchase Coupon</span>
                    </label>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                    <div>
                      <label className="block font-bold text-rg-rosewood mb-1">
                        Order Threshold (₹)
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={cpCfg.threshold}
                        onChange={(e) => updateCpCfg({ threshold: Number(e.target.value) })}
                        className="w-full px-3 py-2 rounded-xl border border-rg-border"
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-rg-rosewood mb-1">
                        Coupon Type
                      </label>
                      <select
                        value={cpCfg.discount_type}
                        onChange={(e) =>
                          updateCpCfg({
                            discount_type: e.target.value === 'percent' ? 'percent' : 'flat',
                          })
                        }
                        className="w-full px-3 py-2 rounded-xl border border-rg-border"
                      >
                        <option value="flat">Fixed Amount (₹)</option>
                        <option value="percent">Percentage (%)</option>
                      </select>
                    </div>
                    <div>
                      <label className="block font-bold text-rg-rosewood mb-1">
                        Coupon Value ({cpCfg.discount_type === 'percent' ? '%' : '₹'})
                      </label>
                      <input
                        type="number"
                        min={1}
                        value={cpCfg.discount_value}
                        onChange={(e) =>
                          updateCpCfg({ discount_value: Number(e.target.value) })
                        }
                        className="w-full px-3 py-2 rounded-xl border border-rg-border"
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-rg-rosewood mb-1">
                        Max Discount Cap (₹)
                      </label>
                      <input
                        type="number"
                        min={1}
                        value={cpCfg.max_discount ?? ''}
                        onChange={(e) =>
                          updateCpCfg({
                            max_discount: e.target.value ? Number(e.target.value) : null,
                          })
                        }
                        className="w-full px-3 py-2 rounded-xl border border-rg-border"
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-rg-rosewood mb-1">
                        Min Order to Use (₹)
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={cpCfg.min_order}
                        onChange={(e) => updateCpCfg({ min_order: Number(e.target.value) })}
                        className="w-full px-3 py-2 rounded-xl border border-rg-border"
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-rg-rosewood mb-1">
                        Validity (days)
                      </label>
                      <input
                        type="number"
                        min={1}
                        value={cpCfg.validity_days}
                        onChange={(e) =>
                          updateCpCfg({ validity_days: Number(e.target.value) })
                        }
                        className="w-full px-3 py-2 rounded-xl border border-rg-border"
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-rg-rosewood mb-1">
                        Coupon Becomes Active
                      </label>
                      <select
                        value={cpCfg.activation_timing}
                        onChange={(e) =>
                          updateCpCfg({
                            activation_timing:
                              e.target.value === 'after_delivery'
                                ? 'after_delivery'
                                : 'immediately',
                          })
                        }
                        className="w-full px-3 py-2 rounded-xl border border-rg-border"
                      >
                        <option value="immediately">Immediately</option>
                        <option value="after_delivery">After delivery</option>
                      </select>
                    </div>
                    <div className="flex items-end pb-1">
                      <label className="flex items-center gap-2 font-bold text-rg-rosewood cursor-pointer">
                        <input
                          type="checkbox"
                          checked={cpCfg.combine_with_prepaid}
                          onChange={(e) =>
                            updateCpCfg({ combine_with_prepaid: e.target.checked })
                          }
                          className="rounded border-rg-border accent-rg-accent"
                        />
                        <span>Combine with prepaid discount</span>
                      </label>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs font-bold text-rg-rosewood">
                    <label className="flex items-center gap-2 rounded-xl border border-rg-border p-3 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={cpCfg.whatsapp_enabled}
                        onChange={(e) =>
                          updateCpCfg({ whatsapp_enabled: e.target.checked })
                        }
                        className="accent-rg-accent"
                      />
                      <span>Send via WhatsApp Business Cloud API</span>
                    </label>
                    <label className="flex items-center gap-2 rounded-xl border border-rg-border p-3 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={cpCfg.sms_enabled}
                        onChange={(e) => updateCpCfg({ sms_enabled: e.target.checked })}
                        className="accent-rg-accent"
                      />
                      <span>Send via DLT SMS (Fallback / Primary)</span>
                    </label>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-rg-rosewood mb-1">
                      Message Wording (variables: {'{{1}}'} name, {'{{2}}'} order #, {'{{3}}'} code, {'{{4}}'} value, {'{{5}}'} min order, {'{{6}}'} valid till, {'{{7}}'} shop link)
                    </label>
                    <textarea
                      rows={2}
                      value={cpCfg.message_template}
                      onChange={(e) => updateCpCfg({ message_template: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-rg-border text-xs"
                    />
                  </div>

                  <div className="rounded-xl bg-rg-blush/70 border border-rg-border p-3.5 flex flex-col sm:flex-row sm:items-center gap-2.5">
                    <input
                      type="tel"
                      maxLength={10}
                      value={testCouponPhone}
                      onChange={(e) =>
                        setTestCouponPhone(e.target.value.replace(/\D/g, '').slice(0, 10))
                      }
                      placeholder="Owner 10-digit mobile"
                      className="sm:w-52 px-3 py-2 rounded-xl border border-rg-border bg-white text-xs"
                    />
                    <button
                      type="button"
                      disabled={sendingTestCouponMsg}
                      onClick={async () => {
                        setSendingTestCouponMsg(true);
                        try {
                          const res = await fetch('/api/admin/coupons', {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({
                              action: 'sendTest',
                              phone: testCouponPhone,
                              template: cpCfg.message_template,
                            }),
                          });
                          const data = await res.json();
                          if (!res.ok) {
                            setBannerMsg({
                              type: 'err',
                              text: data.error || 'Test message failed.',
                            });
                          } else {
                            setBannerMsg({
                              type: data.ok ? 'ok' : 'err',
                              text: data.ok
                                ? `Test coupon message sent to ${testCouponPhone}!`
                                : `Channels skipped/not configured yet (Preview: "${data.previewText}").`,
                            });
                          }
                        } catch {
                          setBannerMsg({ type: 'err', text: 'Network error sending test.' });
                        } finally {
                          setSendingTestCouponMsg(false);
                        }
                      }}
                      className="min-h-[40px] inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-rg-primary hover:bg-rg-primary-hover text-white text-xs font-bold"
                    >
                      {sendingTestCouponMsg && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                      <span>Send test message</span>
                    </button>
                  </div>
                </div>
              );
            })()}

            {/* Settings > Hero Banners shortcut */}
            <div className="rounded-2xl bg-white border border-rg-border p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="font-heading text-base font-bold text-rg-rosewood">
                  Settings &rsaquo; Hero Banners ({banners.length}/6 slides)
                </h2>
                <p className="text-xs text-rg-muted-on-white mt-0.5">
                  Add, remove, or reorder up to 6 home page hero banner slides.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab('banners')}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rg-tile hover:bg-rg-border text-rg-accent text-xs font-bold self-start sm:self-center"
              >
                <Sparkles className="w-4 h-4" />
                <span>Manage Hero Banners</span>
              </button>
            </div>

            {/* Settings > Categories */}
            <div className="rounded-2xl bg-white border border-rg-border p-5 space-y-4">
              <div>
                <h2 className="font-heading text-base font-bold text-rg-rosewood">
                  Settings &rsaquo; Categories (Shop by Category Images)
                </h2>
                <p className="text-xs text-rg-muted-on-white mt-0.5">
                  Use a square photo, at least 800 x 800px, product zoomed in and centred. Remember to click Save All Settings below after updating.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {(
                  [
                    "Men's Watches",
                    "Women's Watches",
                    'Smart Watches',
                    'Earbuds & Headphones',
                    'Earbuds',
                    'Headphones',
                    'Accessories',
                    'Home Gadgets',
                  ] as DisplayCategory[]
                ).map((categoryName) => {
                  const customImg = settings.category_images?.[categoryName] ?? '';
                  return (
                    <div
                      key={categoryName}
                      className="rounded-xl border border-rg-border bg-rg-blush p-3 flex items-center gap-3"
                    >
                      <CategoryVisual
                        category={categoryName}
                        customImageUrl={customImg}
                        variant="rounded"
                        className="w-16 h-16"
                      />
                      <div className="flex-1 min-w-0 space-y-1.5">
                        <p className="text-xs font-extrabold text-rg-rosewood truncate">
                          {categoryName}
                        </p>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <label className="cursor-pointer inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rg-primary hover:bg-rg-primary-hover text-white text-[11px] font-bold">
                            <input
                              type="file"
                              accept="image/*"
                              className="sr-only"
                              onChange={async (e) => {
                                const file = e.target.files?.[0];
                                if (!file) return;
                                setUploadingCategoryImg(categoryName);
                                try {
                                  const url = await uploadSingleImage(file);
                                  setSettings((s) => ({
                                    ...s,
                                    category_images: {
                                      ...(s.category_images ?? {}),
                                      [categoryName]: url,
                                    },
                                  }));
                                } catch (err) {
                                  setBannerMsg({
                                    type: 'err',
                                    text:
                                      err instanceof Error
                                        ? err.message
                                        : 'Category image upload failed.',
                                  });
                                } finally {
                                  setUploadingCategoryImg(null);
                                }
                              }}
                            />
                            {uploadingCategoryImg === categoryName ? (
                              <Loader2 className="w-3 h-3 animate-spin" />
                            ) : (
                              <ImagePlus className="w-3 h-3" />
                            )}
                            <span>{customImg ? 'Replace' : 'Upload'}</span>
                          </label>
                          {customImg && (
                            <button
                              type="button"
                              onClick={() =>
                                setSettings((s) => {
                                  const next = { ...(s.category_images ?? {}) };
                                  delete next[categoryName];
                                  return { ...s, category_images: next };
                                })
                              }
                              className="px-2 py-1 rounded-lg border border-slate-200 bg-white text-[11px] font-semibold text-slate-600 hover:text-red-600"
                            >
                              Reset Default
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="rounded-2xl bg-white border border-rg-border p-5 space-y-4">
              <h2 className="font-heading text-base font-bold text-rg-rosewood">
                Editable Store Pages &amp; Policies (leave blank to use defaults)
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {POLICY_PAGES.map((p) => (
                  <div key={p.slug}>
                    <label className="block text-xs font-bold text-rg-rosewood mb-1">
                      {p.title}
                    </label>
                    <textarea
                      rows={3}
                      value={policiesDraft[p.slug as PolicySlug] ?? ''}
                      onChange={(e) =>
                        setPoliciesDraft((prev) => ({
                          ...prev,
                          [p.slug]: e.target.value,
                        }))
                      }
                      placeholder={`Custom text for ${p.title}...`}
                      className="w-full px-3 py-2 rounded-xl border border-rg-border text-xs"
                    />
                  </div>
                ))}
              </div>
            </div>

            <button
              type="submit"
              disabled={savingSettings}
              className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-rg-primary hover:bg-rg-primary-hover text-white text-sm font-bold"
            >
              {savingSettings && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>Save All Settings</span>
            </button>
          </form>
        )}
      </main>

      {/* ADD / EDIT PRODUCT MODAL */}
      {isProductModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 bg-rg-rosewood/45 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full sm:max-w-4xl max-h-[94vh] overflow-y-auto rounded-t-2xl sm:rounded-2xl bg-white p-4 sm:p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-rg-border sticky top-0 bg-white z-10">
              <h2 className="font-heading text-lg font-bold text-rg-rosewood">
                {editingProduct ? 'Edit Product' : 'Add Product'}
              </h2>
              <button type="button" onClick={closeProductModal}>
                <X className="w-5 h-5" />
              </button>
            </div>

            {formError && (
              <div className="flex items-start gap-2 rounded-xl bg-red-50 border border-red-200 p-3 text-xs text-red-700">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{formError}</span>
              </div>
            )}

            {lowResWarning && (
              <div className="flex items-start gap-2 rounded-xl bg-amber-50 border border-amber-200 p-3 text-xs text-amber-800">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{lowResWarning}</span>
              </div>
            )}

            {(() => {
              const liveCompliance = checkProductCompliance({
                name: form.name,
                brand: form.brand,
                description: form.description,
              });
              if (!liveCompliance.ok) {
                return (
                  <div className="flex items-start gap-2 rounded-xl bg-red-50 border border-red-200 p-3 text-xs font-semibold text-red-700">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{liveCompliance.error}</span>
                  </div>
                );
              }
              return null;
            })()}

            <form onSubmit={handleSaveProduct} className="space-y-4">
              <input
                type="text"
                required
                value={form.name}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                placeholder="Product Name *"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
              />

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                <input
                  type="number"
                  required
                  value={form.price}
                  onChange={(e) => setForm((f) => ({ ...f, price: e.target.value }))}
                  placeholder="Selling Price (₹) *"
                  className="px-3 py-2.5 rounded-xl border border-slate-200 text-sm"
                />
                <input
                  type="number"
                  value={form.mrp}
                  onChange={(e) => setForm((f) => ({ ...f, mrp: e.target.value }))}
                  placeholder="MRP (₹, optional)"
                  className="px-3 py-2.5 rounded-xl border border-slate-200 text-sm"
                />
                <input
                  type="number"
                  value={form.stock_count}
                  onChange={(e) => setForm((f) => ({ ...f, stock_count: e.target.value }))}
                  placeholder="Stock Qty"
                  className="col-span-2 sm:col-span-1 px-3 py-2.5 rounded-xl border border-slate-200 text-sm"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <select
                  value={form.category}
                  onChange={(e) =>
                    setForm((f) => ({
                      ...f,
                      category: e.target.value as ProductCategory,
                    }))
                  }
                  className="px-3 py-2.5 rounded-xl border border-slate-200 bg-white text-sm"
                >
                  {PRODUCT_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>

                <input
                  type="text"
                  value={form.brand}
                  onChange={(e) => setForm((f) => ({ ...f, brand: e.target.value }))}
                  placeholder="Brand (optional)"
                  className="px-3 py-2.5 rounded-xl border border-slate-200 text-sm"
                />

                <input
                  type="text"
                  value={form.colour}
                  onChange={(e) => setForm((f) => ({ ...f, colour: e.target.value }))}
                  placeholder="Colour (e.g. Silver)"
                  className="px-3 py-2.5 rounded-xl border border-slate-200 text-sm"
                />
              </div>

              {/* Tags: Best Seller, New Arrival, Special Offer */}
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-xs font-bold text-rg-rosewood">Tags:</span>
                {PRODUCT_TAGS.map((tag) => {
                  const active = form.tags.includes(tag);
                  return (
                    <button
                      key={tag}
                      type="button"
                      onClick={() =>
                        setForm((f) => ({
                          ...f,
                          tags: active
                            ? f.tags.filter((t) => t !== tag)
                            : [...f.tags, tag],
                        }))
                      }
                      className={`px-3 py-1 rounded-full text-xs font-bold ${
                        active
                          ? 'bg-rg-primary text-white'
                          : 'bg-rg-tile text-rg-rosewood'
                      }`}
                    >
                      {tag}
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  value={form.warranty}
                  onChange={(e) => setForm((f) => ({ ...f, warranty: e.target.value }))}
                  placeholder="Warranty (e.g. 6 Months)"
                  className="px-3 py-2.5 rounded-xl border border-rg-border text-sm"
                />
                <input
                  type="datetime-local"
                  value={form.offer_ends_at}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, offer_ends_at: e.target.value }))
                  }
                  className="px-3 py-2.5 rounded-xl border border-rg-border text-sm"
                />
              </div>

              {/* Side-by-side Product Photos & Product Videos */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-stretch">
              <div className="rounded-xl border border-rg-border bg-rg-blush p-3.5 space-y-3 flex flex-col h-full">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-xs font-extrabold text-rg-rosewood">
                      Product Photos (1–5 photos) *
                    </p>
                    <p className="text-[11px] text-rg-muted">
                      First photo is the Main Image. Auto-compressed to max 1600px @ 85%.
                    </p>
                  </div>
                  <span
                    className={`px-2.5 py-1 rounded-full text-xs font-extrabold shrink-0 ${
                      form.images.length >= MAX_PRODUCT_IMAGES
                        ? 'bg-amber-100 text-amber-800'
                        : 'bg-rg-tile text-rg-accent'
                    }`}
                  >
                    {form.images.length}/{MAX_PRODUCT_IMAGES} photos
                  </span>
                </div>

                {imageLimitMsg && (
                  <div className="flex items-start gap-2 rounded-xl bg-amber-50 border border-amber-200 p-2.5 text-xs font-semibold text-amber-800">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{imageLimitMsg}</span>
                  </div>
                )}

                <label
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragFileOver(true);
                  }}
                  onDragLeave={() => setDragFileOver(false)}
                  onDrop={async (e) => {
                    e.preventDefault();
                    setDragFileOver(false);
                    const dropped = Array.from(e.dataTransfer.files ?? []);
                    if (dropped.length) await handleMultiImageFiles(dropped);
                  }}
                  className={`cursor-pointer rounded-xl border-2 border-dashed p-4 text-center transition-colors min-h-[118px] flex flex-col items-center justify-center ${
                    dragFileOver
                      ? 'border-rg-accent bg-rg-tile'
                      : 'border-rg-border bg-white hover:border-rg-accent'
                  }`}
                >
                  <input
                    type="file"
                    multiple
                    accept="image/*"
                    className="sr-only"
                    onChange={async (e) => {
                      const picked = Array.from(e.target.files ?? []);
                      e.target.value = '';
                      if (picked.length) await handleMultiImageFiles(picked);
                    }}
                  />
                  <div className="flex flex-col items-center gap-1.5 text-xs font-bold text-rg-accent">
                    {uploadingImg ? (
                      <>
                        <Loader2 className="w-5 h-5 animate-spin" />
                        <span>Compressing &amp; uploading photos...</span>
                      </>
                    ) : (
                      <>
                        <ImagePlus className="w-5 h-5" />
                        <span>
                          {form.images.length >= MAX_PRODUCT_IMAGES
                            ? 'Maximum 5 photos reached (remove one to replace)'
                            : 'Tap to choose photos or drag & drop (up to 5)'}
                        </span>
                      </>
                    )}
                  </div>
                </label>

                {form.images.length > 0 && (
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                    {form.images.map((url, idx) => (
                      <div
                        key={`${url}-${idx}`}
                        draggable
                        onDragStart={() => setDraggedIdx(idx)}
                        onDragOver={(e) => e.preventDefault()}
                        onDrop={(e) => {
                          e.preventDefault();
                          if (draggedIdx !== null && draggedIdx !== idx) {
                            handleMoveImage(draggedIdx, idx);
                          }
                          setDraggedIdx(null);
                        }}
                        className={`relative rounded-xl border bg-white p-1.5 flex flex-col gap-1.5 cursor-grab active:cursor-grabbing ${
                          idx === 0
                            ? 'border-rg-accent ring-2 ring-rg-accent/20'
                            : 'border-rg-border'
                        }`}
                      >
                        <div className="relative aspect-square w-full rounded-lg overflow-hidden bg-white">
                          <Image
                            src={url}
                            alt={`Photo ${idx + 1}`}
                            fill
                            sizes="120px"
                            className="object-contain p-1"
                          />
                          {idx === 0 && (
                            <span className="absolute top-1 left-1 px-1.5 py-0.5 rounded bg-rg-primary text-white text-[9px] font-extrabold">
                              MAIN
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={() => handleRemoveImageAt(idx)}
                            aria-label={`Remove photo ${idx + 1}`}
                            className="absolute top-1 right-1 w-6 h-6 rounded-full bg-red-600 text-white flex items-center justify-center shadow-xs hover:bg-red-700"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <div className="flex items-center justify-between gap-1">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => handleMoveImage(idx, idx - 1)}
                            aria-label="Move photo left"
                            className="p-1.5 rounded-lg border border-rg-border text-rg-muted-on-white hover:bg-rg-blush disabled:opacity-30"
                          >
                            <ArrowLeft className="w-3 h-3" />
                          </button>
                          {idx > 0 ? (
                            <button
                              type="button"
                              onClick={() => handleSetMainImage(idx)}
                              title="Set as Main Image"
                              className="flex-1 inline-flex items-center justify-center gap-0.5 px-1 py-1 rounded-lg bg-rg-tile text-rg-accent text-[10px] font-bold hover:bg-rg-border/60"
                            >
                              <Star className="w-2.5 h-2.5" />
                              <span>Main</span>
                            </button>
                          ) : (
                            <span className="text-[10px] font-bold text-rg-accent">
                              #1
                            </span>
                          )}
                          <button
                            type="button"
                            disabled={idx === form.images.length - 1}
                            onClick={() => handleMoveImage(idx, idx + 1)}
                            aria-label="Move photo right"
                            className="p-1.5 rounded-lg border border-rg-border text-rg-muted-on-white hover:bg-rg-blush disabled:opacity-30"
                          >
                            <ArrowRight className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <AdminVideoUploader
                productId={editingProduct?.id}
                items={videoDrafts}
                onChange={setVideoDrafts}
                onStorageCreated={(vid) =>
                  setSessionUploadedVideos((prev) => [...prev, vid])
                }
                onStorageRemoved={(vid) => {
                  const isSession = sessionUploadedVideos.some(
                    (s) =>
                      (vid.storage_path && s.storage_path === vid.storage_path) ||
                      (vid.poster_url && s.poster_url === vid.poster_url)
                  );
                  if (isSession) {
                    setSessionUploadedVideos((prev) =>
                      prev.filter(
                        (s) =>
                          !(
                            (vid.storage_path && s.storage_path === vid.storage_path) ||
                            (vid.poster_url && s.poster_url === vid.poster_url)
                          )
                      )
                    );
                    void deleteUploadedVideoObject(vid);
                  }
                }}
              />
              </div>

              {/* Specifications Rows */}
              <div className="rounded-xl bg-rg-blush border border-rg-border p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-rg-rosewood">Specifications</span>
                  <button
                    type="button"
                    onClick={() =>
                      setForm((f) => ({
                        ...f,
                        specs: [...f.specs, { id: `s-${Date.now()}`, key: '', value: '' }],
                      }))
                    }
                    className="text-xs font-bold text-rg-accent"
                  >
                    + Add Row
                  </button>
                </div>
                {form.specs.map((row) => (
                  <div key={row.id} className="flex gap-2">
                    <input
                      type="text"
                      value={row.key}
                      onChange={(e) =>
                        setForm((f) => ({
                          ...f,
                          specs: f.specs.map((s) =>
                            s.id === row.id ? { ...s, key: e.target.value } : s
                          ),
                        }))
                      }
                      placeholder="Label"
                      className="w-2/5 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs"
                    />
                    <input
                      type="text"
                      value={row.value}
                      onChange={(e) =>
                        setForm((f) => ({
                          ...f,
                          specs: f.specs.map((s) =>
                            s.id === row.id ? { ...s, value: e.target.value } : s
                          ),
                        }))
                      }
                      placeholder="Value"
                      className="flex-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setForm((f) => ({
                          ...f,
                          specs: f.specs.filter((s) => s.id !== row.id),
                        }))
                      }
                      className="text-slate-400 hover:text-red-600 px-1"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>

              <textarea
                rows={3}
                value={form.description}
                onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                placeholder="Product description..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
              />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="flex items-center justify-between rounded-xl bg-rg-blush border border-rg-border px-4 py-3 text-sm font-bold text-rg-rosewood">
                  <span>In Stock</span>
                  <input
                    type="checkbox"
                    checked={form.in_stock}
                    onChange={(e) => setForm((f) => ({ ...f, in_stock: e.target.checked }))}
                  />
                </label>

                <label className="flex items-center justify-between rounded-xl bg-rg-blush border border-rg-border px-4 py-3 text-sm font-bold text-rg-rosewood">
                  <span>Show in New Arrivals</span>
                  <input
                    type="checkbox"
                    checked={form.show_in_new_arrivals}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, show_in_new_arrivals: e.target.checked }))
                    }
                  />
                </label>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={closeProductModal}
                  className="px-4 py-2 rounded-xl border border-rg-border text-sm font-semibold text-rg-rosewood"
                >
                  Cancel
                </button>
                {(() => {
                  const uploadingVideos = videoDrafts.filter(
                    (v) => v.status === 'uploading' || v.status === 'processing'
                  );
                  const videoPct =
                    uploadingVideos.length > 0
                      ? Math.round(
                          uploadingVideos.reduce((s, v) => s + v.progress, 0) /
                            uploadingVideos.length
                        )
                      : 0;
                  const busy = savingProduct || uploadingImg || uploadingVideos.length > 0;
                  return (
                    <button
                      type="submit"
                      disabled={busy}
                      className="px-5 py-2 rounded-xl bg-rg-primary hover:bg-rg-primary-hover disabled:opacity-60 text-white text-sm font-bold inline-flex items-center gap-2"
                    >
                      {busy && <Loader2 className="w-4 h-4 animate-spin" />}
                      <span>
                        {uploadingVideos.length > 0
                          ? `Uploading videos... ${videoPct}%`
                          : editingProduct
                            ? 'Save Changes'
                            : 'Create Product'}
                      </span>
                    </button>
                  );
                })()}
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation */}
      {deletingProduct && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-rg-rosewood/45">
          <div className="w-full max-w-sm rounded-2xl bg-white border border-rg-border p-6 space-y-4">
            <h3 className="font-heading text-lg font-bold text-rg-rosewood">Delete Product?</h3>
            <p className="text-sm text-slate-600">
              Delete <strong>{deletingProduct.name}</strong>? This cannot be undone.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeletingProduct(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-sm font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleDeleteProduct}
                className="px-4 py-2 rounded-xl bg-red-600 text-white text-sm font-bold"
              >
                {deleting ? 'Deleting...' : 'Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
