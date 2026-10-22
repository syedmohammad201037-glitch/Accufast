export type PricingTier = 'retail' | 'wholesale' | 'vip';

export interface CashierShift {
  id: string;
  cashierId: string;
  cashierName: string;
  openingFloat: number;
  startTime: string;
  endTime?: string;
  cashSales: number;
  bankSales: number;
  creditSales: number;
  totalSales: number;
  totalTransactions: number;
  cashDrops: number;
  countedCash?: number;
  variance?: number; // countedCash - (openingFloat + cashSales - cashDrops)
  notes?: string;
  status: 'open' | 'closed';
  createdAt?: any;
}

export interface POSPromotion {
  id: string;
  name: string;
  code: string;
  type: 'percentage' | 'fixed' | 'min_spend' | 'bogo';
  value: number; // e.g. 10% or $15
  minSpend?: number;
  buyQty?: number;
  getFreeQty?: number;
  isActive: boolean;
  validUntil?: string;
}

export interface LoyaltyProfile {
  customerId: string;
  customerName: string;
  pointsBalance: number;
  lifetimePoints: number;
  updatedAt?: any;
}

/**
 * Calculates item price based on selected pricing tier and quantity breaks
 */
export function calculateTierPrice(
  basePrice: number,
  tier: PricingTier = 'retail',
  quantity: number = 1
): number {
  let price = Number(basePrice) || 0;

  // Tier base adjustment
  if (tier === 'wholesale') {
    price = price * 0.85; // 15% wholesale discount
  } else if (tier === 'vip') {
    price = price * 0.90; // 10% VIP loyalty discount
  }

  // Volume quantity break: buying 10+ gives an extra 5% volume discount
  if (quantity >= 10) {
    price = price * 0.95;
  } else if (quantity >= 5) {
    price = price * 0.98;
  }

  return Math.round(price * 100) / 100;
}

/**
 * Evaluates active promotions and coupon codes against cart
 */
export function evaluatePromotions(
  cartTotal: number,
  cartItemCount: number,
  promoCode: string,
  promotions: POSPromotion[]
): { discountAmount: number; appliedPromo?: POSPromotion; message?: string } {
  if (!promotions || promotions.length === 0) {
    return { discountAmount: 0 };
  }

  const codeMatch = promoCode.trim().toUpperCase();

  // 1. Explicit Promo Code Match
  if (codeMatch) {
    const promo = promotions.find(p => p.isActive && p.code.toUpperCase() === codeMatch);
    if (!promo) {
      return { discountAmount: 0, message: 'Invalid or inactive promotional code.' };
    }

    if (promo.minSpend && cartTotal < promo.minSpend) {
      return { 
        discountAmount: 0, 
        message: `Promo requires a minimum spend of ${promo.minSpend}.` 
      };
    }

    let discount = 0;
    if (promo.type === 'percentage') {
      discount = (cartTotal * promo.value) / 100;
    } else if (promo.type === 'fixed') {
      discount = Math.min(promo.value, cartTotal);
    } else if (promo.type === 'min_spend') {
      discount = Math.min(promo.value, cartTotal);
    }

    return {
      discountAmount: Math.round(discount * 100) / 100,
      appliedPromo: promo,
      message: `Coupon Applied: ${promo.name} (-${discount.toFixed(2)})`
    };
  }

  // 2. Automatic Promotions (e.g. Min Spend without code)
  const autoPromo = promotions
    .filter(p => p.isActive && !p.code)
    .sort((a, b) => (b.minSpend || 0) - (a.minSpend || 0))
    .find(p => !p.minSpend || cartTotal >= p.minSpend);

  if (autoPromo) {
    let discount = 0;
    if (autoPromo.type === 'percentage') {
      discount = (cartTotal * autoPromo.value) / 100;
    } else if (autoPromo.type === 'fixed' || autoPromo.type === 'min_spend') {
      discount = Math.min(autoPromo.value, cartTotal);
    }

    return {
      discountAmount: Math.round(discount * 100) / 100,
      appliedPromo: autoPromo,
      message: `Auto Deal: ${autoPromo.name}`
    };
  }

  return { discountAmount: 0 };
}

/**
 * Loyalty calculation rules: 1 point earned per $10 spent
 */
export function calculateLoyaltyPointsEarned(spendAmount: number): number {
  if (spendAmount <= 0) return 0;
  return Math.floor(spendAmount / 10);
}

/**
 * Loyalty redemption: 10 points = $1 discount
 */
export function calculateLoyaltyRedemptionDiscount(pointsToRedeem: number): number {
  if (pointsToRedeem <= 0) return 0;
  return Math.round((pointsToRedeem / 10) * 100) / 100;
}
