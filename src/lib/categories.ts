import type { Product, ProductCategory } from '@/types/product';

export interface CategoryTreeNode {
  id: string;
  slug: string;
  name: string;
  parent_id: string | null;
}

/**
 * Default category tree modeling Watches as a parent category over all watch sub-categories.
 * Dynamic/DB categories or future watch sub-categories added under parent_id = 'watches'
 * are automatically resolved by traverseCategoryDescendants().
 */
export const DEFAULT_CATEGORY_TREE: CategoryTreeNode[] = [
  { id: 'watches', slug: 'watches', name: 'Watches', parent_id: null },
  { id: 'men-watches', slug: 'men-watches', name: "Men's Watches", parent_id: 'watches' },
  { id: 'women-watches', slug: 'women-watches', name: "Women's Watches", parent_id: 'watches' },
  { id: 'smart-watches', slug: 'smart-watches', name: 'Smart Watches', parent_id: 'watches' },
  { id: 'analog-watches', slug: 'analog-watches', name: 'Analog Watches', parent_id: 'watches' },
  { id: 'digital-watches', slug: 'digital-watches', name: 'Digital Watches', parent_id: 'watches' },
  { id: 'earbuds-headphones', slug: 'earbuds-headphones', name: 'Earbuds & Headphones', parent_id: null },
  { id: 'earbuds', slug: 'earbuds', name: 'Earbuds', parent_id: 'earbuds-headphones' },
  { id: 'headphones', slug: 'headphones', name: 'Headphones', parent_id: 'earbuds-headphones' },
  { id: 'accessories', slug: 'accessories', name: 'Accessories', parent_id: null },
  { id: 'home-gadgets', slug: 'home-gadgets', name: 'Home Gadgets', parent_id: null },
];

/**
 * Traverse a category tree recursively from `rootIdOrSlug` to collect the parent
 * and every descendant category node (arbitrary depth, cycle-safe).
 */
export function resolveCategoryTreeDescendants(
  rootIdOrSlug: string,
  tree: CategoryTreeNode[] = DEFAULT_CATEGORY_TREE
): CategoryTreeNode[] {
  const byId = new Map<string, CategoryTreeNode>();
  const childrenByParent = new Map<string, CategoryTreeNode[]>();

  for (const node of tree) {
    byId.set(node.id, node);
    if (node.parent_id) {
      const list = childrenByParent.get(node.parent_id) ?? [];
      list.push(node);
      childrenByParent.set(node.parent_id, list);
    }
  }

  const root =
    byId.get(rootIdOrSlug) ??
    tree.find((n) => n.slug.toLowerCase() === rootIdOrSlug.toLowerCase());
  if (!root) return [];

  const result: CategoryTreeNode[] = [];
  const visited = new Set<string>();
  const queue: CategoryTreeNode[] = [root];

  while (queue.length > 0) {
    const cur = queue.shift()!;
    if (visited.has(cur.id)) continue;
    visited.add(cur.id);
    result.push(cur);
    const kids = childrenByParent.get(cur.id) ?? [];
    for (const kid of kids) {
      if (!visited.has(kid.id)) queue.push(kid);
    }
  }

  return result;
}

/**
 * Collect all matching category/sub_category names for a parent node (e.g. 'watches').
 */
export function getCategoryTreeMatchNames(
  rootIdOrSlug: string,
  tree: CategoryTreeNode[] = DEFAULT_CATEGORY_TREE
): string[] {
  return resolveCategoryTreeDescendants(rootIdOrSlug, tree).map((n) => n.name);
}

/**
 * Check whether a product belongs to a category subtree (e.g. 'watches' matches
 * Men's Watches, Women's Watches, Smart Watches, Analog Watches, Digital Watches,
 * or any product whose category or sub_category matches a child in the tree).
 */
export function productBelongsToCategoryTree(
  product: Pick<Product, 'category' | 'sub_category'>,
  rootIdOrSlug: string,
  tree: CategoryTreeNode[] = DEFAULT_CATEGORY_TREE
): boolean {
  const validNames = new Set(
    getCategoryTreeMatchNames(rootIdOrSlug, tree).map((n) => n.toLowerCase())
  );
  const cat = (product.category || '').trim().toLowerCase();
  const sub = (product.sub_category || '').trim().toLowerCase();
  return validNames.has(cat) || (Boolean(sub) && validNames.has(sub));
}

/**
 * Deduplicated query helper for "All Watches" (/watches & /all-watches).
 */
export function filterWatchProducts(
  products: Product[],
  tree: CategoryTreeNode[] = DEFAULT_CATEGORY_TREE
): Product[] {
  const seen = new Set<string>();
  const out: Product[] = [];
  for (const p of products) {
    if (seen.has(p.id)) continue;
    if (productBelongsToCategoryTree(p, 'watches', tree)) {
      seen.add(p.id);
      out.push(p);
    }
  }
  return out;
}

export const WATCH_SUBCATEGORY_NAMES: ProductCategory[] = [
  "Men's Watches",
  "Women's Watches",
  'Smart Watches',
];
