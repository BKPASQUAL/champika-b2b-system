"use client";

import { useState, useEffect, useRef } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Camera, Upload, X, Loader2, Plus, Save } from "lucide-react";
import { Product, ProductFormData } from "../types";
import { toast } from "sonner";

// Updated hook to support refreshing data
const useSettings = (type: string) => {
  const [data, setData] = useState<
    { id: string; name: string; parent_id?: string; category_id?: string; description?: string }[]
  >([]);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    fetch(`/api/settings/categories?type=${type}`)
      .then((res) => res.json())
      .then((data) => {
        if (Array.isArray(data)) setData(data);
      })
      .catch((err) => console.error(err));
  }, [type, version]);

  const refresh = () => setVersion((prev) => prev + 1);

  return { data, refresh };
};

interface ProductDialogsProps {
  isAddDialogOpen: boolean;
  setIsAddDialogOpen: (open: boolean) => void;
  formData: ProductFormData;
  setFormData: (data: ProductFormData) => void;
  onSave: () => void;
  selectedProduct: Product | null;
  isDeleteDialogOpen: boolean;
  setIsDeleteDialogOpen: (open: boolean) => void;
  onDeleteConfirm: () => void;
  suppliers: { id: string; name: string }[];
  categories: { id: string; name: string; parent_id?: string }[];
}

export function ProductDialogs({
  isAddDialogOpen,
  setIsAddDialogOpen,
  formData,
  setFormData,
  onSave,
  selectedProduct,
  isDeleteDialogOpen,
  setIsDeleteDialogOpen,
  onDeleteConfirm,
  suppliers,
  categories,
}: ProductDialogsProps) {
  // Settings Data
  const { data: brands } = useSettings("brand");
  const { data: families, refresh: refreshFamilies } = useSettings("family");
  const { data: specs, refresh: refreshSpecs } = useSettings("spec");
  const { data: packSizes } = useSettings("pack_size");

  // Pack Size Logic
  const selectedPack = packSizes.find((p) => p.name === formData.unitOfMeasure);
  const packQuantity = selectedPack && selectedPack.description ? parseFloat(selectedPack.description) : 1;
  const isMultiPack = packQuantity > 1;

  // --- Filtering Logic ---
  const mainCategories = categories.filter((c) => !c.parent_id);
  const selectedCatObj = mainCategories.find(
    (c) => c.name === formData.category,
  );
  const selectedCatId = selectedCatObj?.id;

  const subCategories = categories.filter(
    (c) => c.parent_id && c.parent_id === selectedCatId,
  );

  const selectedSubCatObj = subCategories.find(
    (c) => c.name === formData.subCategory,
  );
  const selectedSubCatId = selectedSubCatObj?.id;

  const mainBrands = brands.filter((b) => !b.parent_id);
  const selectedBrandId = mainBrands.find((b) => b.name === formData.brand)?.id;
  const subBrands = brands.filter(
    (b) => b.parent_id && b.parent_id === selectedBrandId,
  );

  // Product families belong to the sub category (or the category if no sub category)
  const familyScopeId = selectedSubCatId || selectedCatId;
  const productFamilies = families.filter(
    (f) => !f.parent_id && f.category_id === familyScopeId,
  );

  const selectedFamilyId = productFamilies.find(
    (f) => f.name.trim() === formData.productFamily?.trim(),
  )?.id;

  // New specs attach to the family if one is picked, else the sub category / category
  const specParentId = selectedFamilyId || selectedSubCatId || selectedCatId;

  const categorySpecs = specs
    .filter(
      (s) =>
        (selectedFamilyId && s.parent_id === selectedFamilyId) ||
        (selectedSubCatId && s.parent_id === selectedSubCatId) ||
        (selectedCatId && s.parent_id === selectedCatId),
    )
    // Same spec name can exist at more than one level; show it once
    .filter(
      (s, i, arr) =>
        arr.findIndex((x) => x.name.trim() === s.name.trim()) === i,
    );

  // --- Add New Product Family Logic ---
  const [isAddingFamily, setIsAddingFamily] = useState(false);
  const [newFamilyName, setNewFamilyName] = useState("");
  const [isSavingFamily, setIsSavingFamily] = useState(false);

  const handleAddFamily = async () => {
    const name = newFamilyName.trim();
    if (!name || !familyScopeId) return;

    setIsSavingFamily(true);
    try {
      const res = await fetch("/api/settings/categories", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          type: "family",
          category_id: familyScopeId,
        }),
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Failed to add product family");
      }

      toast.success("Product family added");
      refreshFamilies();
      setNewFamilyName("");
      setIsAddingFamily(false);
      setFormData({ ...formData, productFamily: name });
    } catch (error) {
      console.error(error);
      toast.error(
        error instanceof Error ? error.message : "Failed to add product family",
      );
    } finally {
      setIsSavingFamily(false);
    }
  };

  // --- Add New Spec Logic ---
  const [isAddingSpec, setIsAddingSpec] = useState(false);
  const [newSpecName, setNewSpecName] = useState("");
  const [isSavingSpec, setIsSavingSpec] = useState(false);

  const handleAddSpec = async () => {
    if (!newSpecName.trim() || !specParentId) return;

    setIsSavingSpec(true);
    try {
      const res = await fetch("/api/settings/categories", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newSpecName.trim(),
          type: "spec",
          parent_id: specParentId,
          category_id: selectedSubCatId || selectedCatId,
        }),
      });

      if (!res.ok) throw new Error("Failed to create spec");

      toast.success("Specification added successfully");
      refreshSpecs();
      setNewSpecName("");
      setIsAddingSpec(false);
      setFormData({ ...formData, sizeSpec: newSpecName.trim() });
    } catch (error) {
      console.error(error);
      toast.error("Failed to add specification");
    } finally {
      setIsSavingSpec(false);
    }
  };

  // Image Upload Logic
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    if (formData.images.length + files.length > 6) {
      toast.error("Maximum 6 images allowed");
      return;
    }
    setUploading(true);
    const uploadedUrls: string[] = [];
    try {
      for (const file of Array.from(files)) {
        const uploadData = new FormData();
        uploadData.append("file", file);
        const res = await fetch("/api/upload", {
          method: "POST",
          body: uploadData,
        });
        if (!res.ok) throw new Error("Upload failed");
        const data = await res.json();
        uploadedUrls.push(data.url);
      }
      setFormData({
        ...formData,
        images: [...formData.images, ...uploadedUrls],
      });
      toast.success("Images uploaded");
    } catch (error) {
      toast.error("Failed to upload image");
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const removeImage = (index: number) => {
    const newImages = formData.images.filter((_, i) => i !== index);
    setFormData({ ...formData, images: newImages });
  };

  const maxImages = 6;
  const showUpload = formData.images.length < maxImages;
  const emptySlotsCount =
    maxImages - formData.images.length - (showUpload ? 1 : 0);
  const emptySlots = Array.from({ length: Math.max(0, emptySlotsCount) });

  return (
    <>
      <Dialog open={isAddDialogOpen} onOpenChange={setIsAddDialogOpen}>
        <DialogContent className="w-[calc(100vw-1rem)] max-w-[calc(100vw-1rem)] sm:max-w-3xl max-h-[92dvh] p-0 gap-0 flex flex-col overflow-hidden">
          <DialogHeader className="px-4 py-3 sm:px-6 sm:py-4 border-b text-left shrink-0">
            <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-2 pr-8">
              <div className="min-w-0">
                <DialogTitle className="flex flex-wrap items-center gap-2 text-base sm:text-lg">
                  {selectedProduct ? "Edit Product" : "Add New Product"}
                  {/* SKU Badge */}
                  {selectedProduct && formData.sku && (
                    <span className="text-sm font-mono bg-slate-100 text-slate-600 px-2 py-0.5 rounded border">
                      {formData.sku}
                    </span>
                  )}
                </DialogTitle>
                <DialogDescription className="hidden sm:block">
                  Details for product inventory and distribution.
                </DialogDescription>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="flex shrink-0 items-center gap-2 border px-2 py-1.5 rounded-lg bg-muted/50">
                  <Switch
                    id="active-mode"
                    checked={formData.isActive}
                    onCheckedChange={(val) =>
                      setFormData({ ...formData, isActive: val })
                    }
                  />
                  <Label htmlFor="active-mode" className="cursor-pointer text-xs">
                    {formData.isActive ? "Active" : "Inactive"}
                  </Label>
                </div>
                <div className="flex shrink-0 items-center gap-2 border px-2 py-1.5 rounded-lg bg-purple-50 border-purple-200">
                  <Switch
                    id="retail-only-mode"
                    checked={formData.retailOnly}
                    onCheckedChange={(val) =>
                      setFormData({ ...formData, retailOnly: val })
                    }
                  />
                  <Label htmlFor="retail-only-mode" className="cursor-pointer text-xs text-purple-700">
                    Retail Only
                  </Label>
                </div>
                <div
                  className="flex shrink-0 items-center gap-2 border px-2 py-1.5 rounded-lg bg-blue-50 border-blue-200"
                  title="Ask for a serial number for every unit when the order is checked"
                >
                  <Switch
                    id="track-serial-mode"
                    checked={!!formData.trackSerial}
                    onCheckedChange={(val) =>
                      setFormData({ ...formData, trackSerial: val })
                    }
                  />
                  <Label htmlFor="track-serial-mode" className="cursor-pointer text-xs text-blue-700">
                    Serial No.
                  </Label>
                </div>
              </div>
            </div>
          </DialogHeader>

          <div className="flex-1 overflow-y-auto overscroll-contain px-4 py-4 sm:px-6 grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-4 content-start">
            {/* NAME & COMPANY CODE ROW (Nested Grid) */}
            <div className="sm:col-span-2 grid grid-cols-1 sm:grid-cols-3 gap-4">
              {/* Product Name - Takes 2/3 Width */}
              <div className="sm:col-span-2 space-y-2">
                <Label>Product Name *</Label>
                <Input
                  value={formData.name}
                  onChange={(e) =>
                    setFormData({ ...formData, name: e.target.value })
                  }
                  placeholder="e.g. SuperBright LED Bulb 9W"
                />
              </div>

              {/* Company Code - Takes 1/3 Width */}
              <div className="space-y-2">
                <Label>Company Code</Label>
                <Input
                  value={formData.companyCode || ""}
                  onChange={(e) =>
                    setFormData({ ...formData, companyCode: e.target.value })
                  }
                  placeholder="e.g. CMP-001"
                  className="font-mono"
                />
              </div>
            </div>

            {/* Category Selection */}
            <div className="space-y-2">
              <Label>Category *</Label>
              <Select
                value={formData.category}
                onValueChange={(val) => {
                  setFormData({
                    ...formData,
                    category: val,
                    subCategory: "",
                    modelType: "",
                    subModel: "",
                    productFamily: "",
                    sizeSpec: "",
                  });
                }}
              >
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="Select Category" />
                </SelectTrigger>
                <SelectContent>
                  {mainCategories.map((c) => (
                    <SelectItem key={c.id} value={c.name}>
                      {c.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label>Sub Category</Label>
              <Select
                value={formData.subCategory}
                onValueChange={(val) =>
                  setFormData({
                    ...formData,
                    subCategory: val === "none" ? "" : val,
                    modelType: "",
                    subModel: "",
                    productFamily: "",
                    sizeSpec: "",
                  })
                }
                disabled={!formData.category}
              >
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="Select Sub Category" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">
                    <span className="italic text-muted-foreground">None</span>
                  </SelectItem>
                  {subCategories.map((c) => (
                    <SelectItem key={c.id} value={c.name}>
                      {c.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* Product Family */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label>Product Family</Label>
                {formData.category && (
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-6 px-2 text-xs text-blue-600 hover:text-blue-800"
                    onClick={() => {
                      setIsAddingFamily(!isAddingFamily);
                      setNewFamilyName("");
                    }}
                  >
                    <Plus className="w-3 h-3 mr-1" />
                    {isAddingFamily ? "Cancel" : "Add New"}
                  </Button>
                )}
              </div>

              {isAddingFamily ? (
                <div className="flex gap-2">
                  <Input
                    value={newFamilyName}
                    onChange={(e) => setNewFamilyName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        handleAddFamily();
                      }
                    }}
                    placeholder={`New family in ${formData.subCategory || formData.category}`}
                    className="h-9"
                  />
                  <Button
                    size="sm"
                    onClick={handleAddFamily}
                    disabled={!newFamilyName.trim() || isSavingFamily}
                  >
                    {isSavingFamily ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Save className="h-4 w-4" />
                    )}
                  </Button>
                </div>
              ) : (
                <Select
                  value={formData.productFamily || ""}
                  onValueChange={(val) =>
                    setFormData({
                      ...formData,
                      productFamily: val === "none" ? "" : val,
                    })
                  }
                  disabled={!formData.category}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder="Select Product Family" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">None</SelectItem>
                    {productFamilies.length > 0 ? (
                      productFamilies.map((f) => (
                        <SelectItem key={f.id} value={f.name}>
                          {f.name}
                        </SelectItem>
                      ))
                    ) : (
                      <SelectItem value="no-families" disabled>
                        No families yet - click Add New
                      </SelectItem>
                    )}
                  </SelectContent>
                </Select>
              )}
            </div>

            {/* Specification with Add New Logic */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label>Specification</Label>
                {formData.category && (
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-6 px-2 text-xs text-blue-600 hover:text-blue-800"
                    onClick={() => {
                      setIsAddingSpec(!isAddingSpec);
                      setNewSpecName("");
                    }}
                  >
                    <Plus className="w-3 h-3 mr-1" />
                    {isAddingSpec ? "Cancel" : "Add New"}
                  </Button>
                )}
              </div>

              {isAddingSpec ? (
                <div className="flex gap-2">
                  <Input
                    value={newSpecName}
                    onChange={(e) => setNewSpecName(e.target.value)}
                    placeholder="New spec"
                    className="h-9"
                  />
                  <Button
                    size="sm"
                    onClick={handleAddSpec}
                    disabled={!newSpecName.trim() || isSavingSpec}
                  >
                    {isSavingSpec ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Save className="h-4 w-4" />
                    )}
                  </Button>
                </div>
              ) : (
                <Select
                  value={formData.sizeSpec}
                  onValueChange={(val) =>
                    setFormData({
                      ...formData,
                      sizeSpec: val === "none" ? "" : val,
                    })
                  }
                  disabled={!formData.category}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder="Select Spec" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">None</SelectItem>
                    {categorySpecs.length > 0 ? (
                      categorySpecs.map((s) => (
                        <SelectItem key={s.id} value={s.name}>
                          {s.name}
                        </SelectItem>
                      ))
                    ) : (
                      <SelectItem value="no-specs" disabled>
                        No specs found
                      </SelectItem>
                    )}
                  </SelectContent>
                </Select>
              )}
            </div>

            {/* Brand */}
            <div className="space-y-2">
              <Label>Brand</Label>
              <Select
                value={formData.brand}
                onValueChange={(val) =>
                  setFormData({
                    ...formData,
                    brand: val === "none" ? "" : val,
                    subBrand: "",
                  })
                }
              >
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="Select Brand" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">None</SelectItem>
                  {mainBrands.map((b) => (
                    <SelectItem key={b.id} value={b.name}>
                      {b.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* Sub Brand */}
            <div className="space-y-2">
              <Label>Sub Brand</Label>
              <Select
                value={formData.subBrand}
                onValueChange={(val) =>
                  setFormData({
                    ...formData,
                    subBrand: val === "none" ? "" : val,
                  })
                }
                disabled={!formData.brand}
              >
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="Select Sub Brand" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">None</SelectItem>
                  {subBrands.map((b) => (
                    <SelectItem key={b.id} value={b.name}>
                      {b.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>


            {/* Supplier */}
            <div className="space-y-2">
              <Label>Supplier *</Label>
              <Select
                value={formData.supplier}
                onValueChange={async (val) => {
                  const current = { ...formData, supplier: val };
                  setFormData(current);
                  if (selectedProduct) {
                    const res = await fetch(`/api/products/next-sku?supplier=${encodeURIComponent(val)}`);
                    if (res.ok) {
                      const { sku } = await res.json();
                      setFormData({ ...current, sku });
                    }
                  }
                }}
              >
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="Select Supplier" />
                </SelectTrigger>
                <SelectContent>
                  {suppliers.map((s) => (
                    <SelectItem key={s.id} value={s.name}>
                      {s.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* Pricing Section */}
            <div className="sm:col-span-2 grid grid-cols-2 sm:grid-cols-3 gap-3 sm:gap-4 border-t pt-4">
              <div className="space-y-2">
                <Label>MRP (LKR)</Label>
                <Input
                  type="number"
                  step="0.01"
                  value={formData.mrp}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      mrp: parseFloat(e.target.value) || 0,
                    })
                  }
                />
                {isMultiPack && Number(formData.mrp) > 0 && (
                  <p className="text-[10px] text-muted-foreground -mt-1">
                    Per Pcs: {(Number(formData.mrp) / packQuantity).toFixed(2)}
                  </p>
                )}
              </div>
              <div className="space-y-2">
                <Label>Selling Price (LKR)</Label>
                <Input
                  type="number"
                  step="0.01"
                  value={formData.sellingPrice}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      sellingPrice: parseFloat(e.target.value) || 0,
                    })
                  }
                  className="border-green-200 focus-visible:ring-green-400"
                />
                {isMultiPack && Number(formData.sellingPrice) > 0 && (
                  <p className="text-[10px] text-muted-foreground -mt-1">
                    Per Pcs: {(Number(formData.sellingPrice) / packQuantity).toFixed(2)}
                  </p>
                )}
              </div>
              <div className="space-y-2">
                <Label>Cost Price (LKR)</Label>
                <Input
                  type="number"
                  step="0.01"
                  value={formData.costPrice}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      costPrice: parseFloat(e.target.value) || 0,
                    })
                  }
                />
                {isMultiPack && Number(formData.costPrice) > 0 && (
                  <p className="text-[10px] text-muted-foreground -mt-1">
                    Per Pcs: {(Number(formData.costPrice) / packQuantity).toFixed(2)}
                  </p>
                )}
              </div>
            </div>

            {/* Retail Portal Pricing - always visible */}
            <div className="sm:col-span-2 border border-purple-200 rounded-lg p-4 bg-purple-50/50">
              <div className="flex items-center gap-2 mb-3">
                <span className="text-xs font-semibold text-purple-700 uppercase tracking-wide">Retail Portal Pricing</span>
                {!formData.retailOnly && (
                  <span className="text-[10px] text-muted-foreground">(optional — only used if product is marked Retail Only)</span>
                )}
              </div>
              <div className="space-y-2">
                <Label className="text-purple-700">Retail Price (LKR)</Label>
                <Input
                  type="number"
                  step="0.01"
                  value={formData.retailPrice}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      retailPrice: parseFloat(e.target.value) || "",
                    })
                  }
                  placeholder="e.g. 350.00 — leave empty to use selling price"
                  className="border-purple-200 focus-visible:ring-purple-400"
                />
                <p className="text-[10px] text-purple-600">
                  When set, this price is used in the retail walk-in sales portal instead of the regular selling price.
                </p>
              </div>
            </div>

            {/* Stock Section */}
            <div className="sm:col-span-2 grid grid-cols-2 sm:grid-cols-3 gap-3 sm:gap-4 pt-4">
              <div className="col-span-2 sm:col-span-1 space-y-2">
                <Label>Pack Size (Unit)</Label>
                <Select
                  value={formData.unitOfMeasure}
                  onValueChange={(val) =>
                    setFormData({ ...formData, unitOfMeasure: val })
                  }
                >
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder="Select Pack Size" />
                  </SelectTrigger>
                  <SelectContent>
                    {!packSizes.some(p => p.name.toLowerCase() === 'pcs') && (
                      <SelectItem value="Pcs">Pcs (1 pc)</SelectItem>
                    )}
                    {packSizes.map((pack) => (
                      <SelectItem key={pack.id} value={pack.name}>
                        {pack.name} {pack.description && `(${pack.description} pcs)`}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Initial Stock (Main Warehouse)</Label>
                <Input
                  type="number"
                  value={formData.stock}
                  disabled={!!selectedProduct}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      stock: parseFloat(e.target.value) || 0,
                    })
                  }
                />
              </div>
              <div className="space-y-2">
                <Label>Min Stock Alert</Label>
                <Input
                  type="number"
                  value={formData.minStock}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      minStock: parseFloat(e.target.value) || 0,
                    })
                  }
                />
              </div>
            </div>

            {/* Images */}
            <div className="sm:col-span-2 space-y-3 pt-4 border-t mt-2">
              <div className="flex items-center justify-between">
                <Label className="flex items-center gap-2">
                  <Camera className="w-4 h-4" /> Images
                </Label>
                <span className="text-xs text-muted-foreground">
                  {formData.images.length}/6
                </span>
              </div>
              <div className="grid grid-cols-4 sm:grid-cols-6 gap-2 sm:gap-3">
                {showUpload && (
                  <div
                    className="aspect-square rounded-lg border-2 border-dashed flex flex-col items-center justify-center cursor-pointer hover:bg-slate-50 transition-all"
                    onClick={() => !uploading && fileInputRef.current?.click()}
                  >
                    {uploading ? (
                      <Loader2 className="animate-spin text-slate-600" />
                    ) : (
                      <Upload className="text-slate-400" />
                    )}
                    <input
                      type="file"
                      ref={fileInputRef}
                      className="hidden"
                      accept="image/*"
                      multiple
                      onChange={handleImageUpload}
                      disabled={uploading}
                    />
                  </div>
                )}
                {formData.images.map((imgSrc, index) => (
                  <div
                    key={index}
                    className="aspect-square rounded-lg border bg-muted relative group overflow-hidden"
                  >
                    <img
                      src={imgSrc}
                      alt="Product"
                      className="w-full h-full object-cover"
                    />
                    <button
                      onClick={() => removeImage(index)}
                      className="absolute top-1 right-1 bg-red-500 text-white rounded-full p-0.5 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                ))}
                {emptySlots.map((_, i) => (
                  <div
                    key={`empty-${i}`}
                    className="aspect-square rounded-lg border-2 border-dashed border-muted-foreground/10"
                  />
                ))}
              </div>
            </div>
          </div>

          <DialogFooter className="shrink-0 border-t bg-white px-4 py-3 sm:px-6 grid grid-cols-2 gap-2 sm:flex sm:justify-end">
            <Button
              variant="outline"
              onClick={() => setIsAddDialogOpen(false)}
              disabled={isSavingSpec}
            >
              Cancel
            </Button>
            <Button onClick={onSave} disabled={uploading || isSavingSpec}>
              {selectedProduct ? "Update Product" : "Save Product"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Dialog */}
      <Dialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete Product?</DialogTitle>
            <DialogDescription>This action cannot be undone.</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setIsDeleteDialogOpen(false)}
            >
              Cancel
            </Button>
            <Button variant="destructive" onClick={onDeleteConfirm}>
              Delete
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
