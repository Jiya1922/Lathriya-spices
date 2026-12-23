export interface ProductVariant {
  id: number;
  weight: string;
  price: number;
  stock_quantity: number;
  is_default: boolean;
}

export interface Category {
  id: number;
  name: string;
  slug: string;
  description: string;
  image_url: string;
  product_count: number;
}

export interface Product {
  id: number;
  name: string;
  slug: string;
  category: {
    id: number;
    name: string;
    slug: string;
  } | null;
  description: string;
  benefits: string[];
  ingredients: string[];
  storage_info: string;
  price_notice: string;
  image_url: string;
  side_image_url: string;
  package_image_url: string;
  is_featured: boolean;
  starting_price: number;
  avg_rating: number;
  review_count: number;
  total_stock_quantity: number;
  variants: ProductVariant[];
}

export interface ReviewItem {
  id: number;
  user_name: string;
  rating: number;
  comment: string;
  created_at: string;
}

export interface CartItem {
  id: number;
  variant_id: number;
  product_id: number;
  product_name: string;
  product_slug: string;
  variant_weight: string;
  price: number;
  quantity: number;
  stock_quantity: number;
  image_url: string;
  item_total: number;
  reserved_at: string;
}

export interface UserProfile {
  first_name?: string;
  last_name?: string;
  email?: string;
  phone: string;
  address: string;
  state: string;
  district: string;
  pincode: string;
  is_complete: boolean;
}

export interface AuthUser {
  id: number;
  username: string;
  email: string;
  first_name: string;
  last_name: string;
  is_staff: boolean;
}

export interface OrderItem {
  id: number;
  product_name: string;
  quantity: number;
  price: number;
  subtotal: number;
}

export interface Order {
  id: number;
  order_number: string;
  first_name: string;
  last_name: string;
  email: string;
  phone: string;
  address: string;
  state: string;
  district: string;
  pincode: string;
  total_amount: number;
  status: "PENDING" | "PAID" | "FAILED" | "CANCELLED";
  tracking_number: string;
  razorpay_order_id: string;
  razorpay_payment_id: string;
  receipt_url: string | null;
  created_at: string;
  items: OrderItem[];
}

export interface SiteConfig {
  store_name: string;
  tagline: string;
  email: string;
  location: string;
  fssai_license: string;
  google_login_path: string;
}
