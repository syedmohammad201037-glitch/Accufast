export interface UnitOption {
  label: string;
  unit: string;
  multiplier: number;
  price?: number;
  isBase?: boolean;
}

export const STANDARD_UNITS = [
  // Discrete / Standard
  { value: 'pc', label: 'Piece (pc)', category: 'discrete' },
  { value: 'pack', label: 'Packet / Pack', category: 'discrete' },
  { value: 'box', label: 'Box', category: 'discrete' },
  { value: 'bag', label: 'Bag / Sack', category: 'discrete' },
  { value: 'carton', label: 'Carton', category: 'discrete' },
  { value: 'doz', label: 'Dozen (12 pcs)', category: 'discrete' },
  { value: 'set', label: 'Set', category: 'discrete' },

  // Loose Weight / Liquids (Measuring)
  { value: 'kg', label: 'Kilogram (kg)', category: 'weight' },
  { value: 'g', label: 'Gram (g)', category: 'weight' },
  { value: 'mg', label: 'Milligram (mg)', category: 'weight' },
  { value: 'maund', label: 'Maund (40 kg)', category: 'weight' },
  { value: 'ton', label: 'Ton (1000 kg)', category: 'weight' },
  { value: 'lb', label: 'Pound (lb)', category: 'weight' },
  { value: 'ltr', label: 'Liter (Ltr)', category: 'volume' },
  { value: 'ml', label: 'Milliliter (ml)', category: 'volume' },
  { value: 'gallon', label: 'Gallon', category: 'volume' },
  { value: 'm', label: 'Meter (m)', category: 'length' },
  { value: 'cm', label: 'Centimeter (cm)', category: 'length' },
  { value: 'ft', label: 'Feet (ft)', category: 'length' },

  // Pharma / Medical Store
  { value: 'tablet', label: 'Tablet (Tab)', category: 'pharma' },
  { value: 'capsule', label: 'Capsule (Cap)', category: 'pharma' },
  { value: 'strip', label: 'Strip (Leaf)', category: 'pharma' },
  { value: 'bottle', label: 'Bottle (Syrup/Liquid)', category: 'pharma' },
  { value: 'vial', label: 'Vial', category: 'pharma' },
  { value: 'ampoule', label: 'Ampoule', category: 'pharma' },
  { value: 'sachet', label: 'Sachet', category: 'pharma' },
];

/**
  * Check if a unit supports fractional/decimal quantities (e.g. 0.25 kg, 1.5 ltr)
  */
export function isDecimalUnit(unit?: string, allowDecimals?: boolean): boolean {
  if (allowDecimals) return true;
  if (!unit) return false;
  const u = unit.toLowerCase().trim();
  const decimalUnits = ['kg', 'g', 'mg', 'ltr', 'l', 'ml', 'm', 'cm', 'ft', 'yard', 'lb', 'maund', 'ton', 'gallon'];
  return decimalUnits.includes(u);
}

/**
  * Get unit step value for inputs
  */
export function getUnitInputStep(unit?: string, allowDecimals?: boolean): string {
  return isDecimalUnit(unit, allowDecimals) ? 'any' : '1';
}

/**
  * Get all available unit options for a product (base, secondary, tertiary & auto conversions)
  */
export function getProductUnitOptions(product?: {
  unit?: string;
  price?: number;
  cost?: number;
  secondaryUnit?: string;
  secondaryConversionFactor?: number;
  secondaryPrice?: number;
  tertiaryUnit?: string;
  tertiaryConversionFactor?: number;
  tertiaryPrice?: number;
}): UnitOption[] {
  if (!product) return [{ label: 'Piece (pc)', unit: 'pc', multiplier: 1, isBase: true }];

  const baseUnit = (product.unit || 'pc').trim();
  const basePrice = product.price || 0;

  const options: UnitOption[] = [
    {
      label: baseUnit.toUpperCase(),
      unit: baseUnit,
      multiplier: 1,
      price: basePrice,
      isBase: true
    }
  ];

  // Secondary Unit (e.g., Strip = 10 Tablets)
  if (product.secondaryUnit && product.secondaryUnit.trim() && product.secondaryUnit !== baseUnit) {
    const factor = Number(product.secondaryConversionFactor) || 1;
    const secPrice = product.secondaryPrice && product.secondaryPrice > 0 
      ? product.secondaryPrice 
      : Number((basePrice * factor).toFixed(2));

    options.push({
      label: `${product.secondaryUnit.toUpperCase()} (${factor} ${baseUnit})`,
      unit: product.secondaryUnit,
      multiplier: factor,
      price: secPrice
    });
  }

  // Tertiary Unit (e.g., Box = 100 Tablets or 10 Strips)
  if (product.tertiaryUnit && product.tertiaryUnit.trim() && product.tertiaryUnit !== baseUnit && product.tertiaryUnit !== product.secondaryUnit) {
    const factor = Number(product.tertiaryConversionFactor) || 1;
    const tertPrice = product.tertiaryPrice && product.tertiaryPrice > 0 
      ? product.tertiaryPrice 
      : Number((basePrice * factor).toFixed(2));

    options.push({
      label: `${product.tertiaryUnit.toUpperCase()} (${factor} ${baseUnit})`,
      unit: product.tertiaryUnit,
      multiplier: factor,
      price: tertPrice
    });
  }

  // Auto-add standard unit weight/volume conversions if not already explicitly present
  const normBase = baseUnit.toLowerCase();
  
  // kg <-> g
  if (normBase === 'kg' || normBase === 'kilogram') {
    if (!options.some(o => o.unit.toLowerCase() === 'g')) {
      options.push({
        label: 'Gram (g)',
        unit: 'g',
        multiplier: 0.001,
        price: Number((basePrice / 1000).toFixed(4))
      });
    }
  } else if (normBase === 'g' || normBase === 'gram') {
    if (!options.some(o => o.unit.toLowerCase() === 'kg')) {
      options.push({
        label: 'Kilogram (kg)',
        unit: 'kg',
        multiplier: 1000,
        price: Number((basePrice * 1000).toFixed(2))
      });
    }
  }

  // ltr <-> ml
  if (normBase === 'ltr' || normBase === 'l' || normBase === 'liter') {
    if (!options.some(o => o.unit.toLowerCase() === 'ml')) {
      options.push({
        label: 'Milliliter (ml)',
        unit: 'ml',
        multiplier: 0.001,
        price: Number((basePrice / 1000).toFixed(4))
      });
    }
  } else if (normBase === 'ml' || normBase === 'milliliter') {
    if (!options.some(o => o.unit.toLowerCase() === 'ltr' || o.unit.toLowerCase() === 'l')) {
      options.push({
        label: 'Liter (Ltr)',
        unit: 'ltr',
        multiplier: 1000,
        price: Number((basePrice * 1000).toFixed(2))
      });
    }
  }

  return options;
}

/**
  * Format quantity nicely with unit string
  */
export function formatQuantityWithUnit(quantity: number, unit?: string): string {
  const q = Number(quantity) || 0;
  const unitStr = unit ? ` ${unit}` : '';
  
  if (Number.isInteger(q)) {
    return `${q}${unitStr}`;
  }
  // Decimal display
  return `${Number(q.toFixed(3))}${unitStr}`;
}

/**
  * Formats detailed stock representation for multi-unit items
  * e.g. "120 Tablets (12 Strips / 1 Box)" or "15.5 kg"
  */
export function formatDetailedStock(product: {
  stockLevel: number;
  unit?: string;
  secondaryUnit?: string;
  secondaryConversionFactor?: number;
  tertiaryUnit?: string;
  tertiaryConversionFactor?: number;
}): string {
  const stock = Number(product.stockLevel) || 0;
  const baseUnit = product.unit || 'pc';
  const baseFormatted = formatQuantityWithUnit(stock, baseUnit);

  const parts: string[] = [];

  if (product.secondaryUnit && product.secondaryConversionFactor && product.secondaryConversionFactor > 1) {
    const secQty = Number((stock / product.secondaryConversionFactor).toFixed(2));
    parts.push(`${secQty} ${product.secondaryUnit}`);
  }

  if (product.tertiaryUnit && product.tertiaryConversionFactor && product.tertiaryConversionFactor > 1) {
    const tertQty = Number((stock / product.tertiaryConversionFactor).toFixed(2));
    parts.push(`${tertQty} ${product.tertiaryUnit}`);
  }

  if (parts.length > 0) {
    return `${baseFormatted} (${parts.join(' / ')})`;
  }

  return baseFormatted;
}
