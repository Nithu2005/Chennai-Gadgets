export const PRODUCT_CATEGORIES = [
  'Watches',
  'Smart Watches',
  'Earbuds',
  'Headphones',
  'Accessories',
  'Home Gadgets',
] as const;

export type ProductCategory = (typeof PRODUCT_CATEGORIES)[number];

export interface Product {
  id: string;
  name: string;
  price: number;
  category: ProductCategory;
  description: string;
  image_url: string;
  in_stock: boolean;
  created_at: string;
}

export interface ProductInput {
  name: string;
  price: number;
  category: ProductCategory;
  description: string;
  image_url: string;
  in_stock: boolean;
}

export interface CartItem {
  product: Product;
  quantity: number;
}
