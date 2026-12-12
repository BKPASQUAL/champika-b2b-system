// app/dashboard/office/orange/products/_components/ProductStats.tsx
import { ProductStatsBar } from "@/components/products/ProductStatsBar";
import { Product } from "../types";

interface ProductStatsProps {
  products: Product[];
}

export function ProductStats({ products }: ProductStatsProps) {
  const totalCostValue = products.reduce((sum, p) => sum + p.totalCost, 0);
  const lowStockCount = products.filter(
    (p) => p.stock > 0 && p.stock < p.minStock
  ).length;
  const outOfStockCount = products.filter((p) => p.stock === 0).length;

  return (
    <ProductStatsBar
      total={products.length}
      totalLabel="Total Orange Products"
      totalHint="Active items in catalog"
      stockCost={totalCostValue}
      costHint="Total inventory investment"
      lowStock={lowStockCount}
      outOfStock={outOfStockCount}
      accent="orange"
    />
  );
}
