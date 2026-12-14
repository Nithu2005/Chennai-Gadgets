export const PRODUCT_CATEGORIES = [
  'Watches',
  'Smart Watches',
  'Earbuds',
  'Headphones',
  'Accessories',
  'Home Gadgets',
] as const;

export type ProductCategory = (typeof PRODUCT_CATEGORIES)[number];

export type ProductSpecifications = Record<string, string>;

export interface Product {
  id: string;
  name: string;
  price: number;
  mrp: number | null;
  category: ProductCategory;
  brand: string;
  description: string;
  image_url: string;
  extra_images: string[];
  specifications: ProductSpecifications;
  in_stock: boolean;
  created_at: string;
}

export interface ProductInput {
  name: string;
  price: number;
  mrp: number | null;
  category: ProductCategory;
  brand: string;
  description: string;
  image_url: string;
  extra_images: string[];
  specifications: ProductSpecifications;
  in_stock: boolean;
}

export interface CartItem {
  product: Product;
  quantity: number;
}
