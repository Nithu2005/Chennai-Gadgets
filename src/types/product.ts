export const PRODUCT_CATEGORIES = [
  "Men's Watches",
  "Women's Watches",
  'Smart Watches',
  'Earbuds',
  'Headphones',
  'Accessories',
  'Home Gadgets',
] as const;

export type ProductCategory = (typeof PRODUCT_CATEGORIES)[number];

export const WATCH_GENDERS = ['Men', 'Women'] as const;
export type WatchGender = (typeof WATCH_GENDERS)[number] | '';

export const PRODUCT_TAGS = [
  'Best Seller',
  'New Arrival',
  'Special Offer',
] as const;
export type ProductTag = (typeof PRODUCT_TAGS)[number];

export type ProductSpecifications = Record<string, string>;

export interface Product {
  id: string;
  name: string;
  slug: string;
  price: number;
  mrp: number | null;
  category: ProductCategory;
  sub_category: string;
  watch_gender: WatchGender;
  brand: string;
  colour: string;
  description: string;
  image_url: string;
  extra_images: string[];
  images: string[];
  specifications: ProductSpecifications;
  warranty: string;
  tags: string[];
  offer_ends_at: string | null;
  popularity_score: number;
  stock_count: number;
  is_placeholder: boolean;
  rating_avg: number;
  rating_count: number;
  show_in_new_arrivals: boolean;
  in_stock: boolean;
  created_at: string;
}

export interface ProductInput {
  name: string;
  slug: string;
  price: number;
  mrp: number | null;
  category: ProductCategory;
  sub_category: string;
  watch_gender: WatchGender;
  brand: string;
  colour: string;
  description: string;
  image_url: string;
  extra_images: string[];
  images: string[];
  specifications: ProductSpecifications;
  warranty: string;
  tags: string[];
  offer_ends_at: string | null;
  stock_count: number;
  is_placeholder: boolean;
  show_in_new_arrivals: boolean;
  in_stock: boolean;
}

export interface CartItem {
  product: Product;
  quantity: number;
}
