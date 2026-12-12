// app/dashboard/office/distribution/customers/_components/CustomerDialogs.tsx
"use client";

import { useState, useEffect } from "react";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { MapPin, Loader2, Store, Wallet } from "lucide-react";
import { UseLocationButton } from "@/components/customers/UseLocationButton";
import { Customer, CustomerFormData, CustomerStatus } from "../types";

interface CustomerDialogsProps {
  isAddDialogOpen: boolean;
  setIsAddDialogOpen: (open: boolean) => void;
  formData: CustomerFormData;
  setFormData: (data: CustomerFormData) => void;
  onSave: () => void;
  selectedCustomer: Customer | null;
  isDeleteDialogOpen: boolean;
  setIsDeleteDialogOpen: (open: boolean) => void;
  onDeleteConfirm: () => void;
}

export function CustomerDialogs({
  isAddDialogOpen,
  setIsAddDialogOpen,
  formData,
  setFormData,
  onSave,
  selectedCustomer,
  isDeleteDialogOpen,
  setIsDeleteDialogOpen,
  onDeleteConfirm,
}: CustomerDialogsProps) {
  const [routes, setRoutes] = useState<{ id: string; name: string; phone?: string; ownerName?: string; }[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const fetchData = async () => {
      if (!isAddDialogOpen) return;
      try {
        setLoading(true);
        // Only fetch routes, business ID is fixed
        const routesRes = await fetch("/api/settings/categories?type=route");
        if (routesRes.ok) setRoutes(await routesRes.json());
      } catch (error) {
        console.error("Failed to fetch data", error);
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, [isAddDialogOpen]);

  return (
    <>
      <Dialog open={isAddDialogOpen} onOpenChange={setIsAddDialogOpen}>
        <DialogContent className="w-[calc(100vw-1rem)] max-w-[calc(100vw-1rem)] sm:max-w-2xl max-h-[92dvh] p-0 gap-0 flex flex-col overflow-hidden">
          <DialogHeader className="px-4 py-3 sm:px-6 sm:py-4 border-b text-left shrink-0 pr-12">
            <DialogTitle className="text-base sm:text-lg">
              {selectedCustomer ? "Edit Customer" : "Add New Customer"}
            </DialogTitle>
            <DialogDescription className="text-xs sm:text-sm">
              {selectedCustomer
                ? "Update customer details."
                : "Enter new customer information below."}
            </DialogDescription>
          </DialogHeader>

          <div className="flex-1 overflow-y-auto overscroll-contain bg-slate-50 px-3 py-3 sm:px-6 sm:py-4 space-y-3">
            <section className="rounded-xl border bg-white p-3 sm:p-4 grid grid-cols-2 gap-x-3 gap-y-3 sm:gap-x-4 sm:gap-y-4 shadow-xs">
            <div className="col-span-2 flex items-center gap-2">
              <span className="flex h-6 w-6 items-center justify-center rounded-md bg-blue-50 text-blue-600"><Store className="h-3.5 w-3.5" /></span>
              <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-700">Shop & contact</h3>
            </div>

            {/* Shop Name */}
            <div className="col-span-2 space-y-1.5 min-w-0">
              <Label className="text-xs sm:text-sm">Shop Name *</Label>
              <Input
                value={formData.shopName}
                onChange={(e) =>
                  setFormData({ ...formData, shopName: e.target.value })
                }
                placeholder="e.g. Singer Plus - Galle"
              />
            </div>

            {/* Owner Name */}
            <div className="space-y-1.5 min-w-0">
              <Label className="text-xs sm:text-sm">Owner / Contact</Label>
              <Input
                value={formData.ownerName}
                onChange={(e) =>
                  setFormData({ ...formData, ownerName: e.target.value })
                }
                placeholder="e.g. Mr. Perera"
              />
            </div>

            {/* Phone */}
            <div className="space-y-1.5 min-w-0">
              <Label className="text-xs sm:text-sm">Phone</Label>
              <Input
                type="tel"
                inputMode="tel"
                value={formData.phone}
                onChange={(e) =>
                  setFormData({ ...formData, phone: e.target.value })
                }
                placeholder="077xxxxxxx"
              />
            </div>

            {/* Email */}
            <div className="col-span-2 space-y-1.5 min-w-0">
              <Label className="text-xs sm:text-sm">Email (Optional)</Label>
              <Input
                type="email"
                value={formData.email}
                onChange={(e) =>
                  setFormData({ ...formData, email: e.target.value })
                }
                placeholder="email@example.com"
              />
            </div>

            </section>

            <section className="rounded-xl border bg-white p-3 sm:p-4 grid grid-cols-2 gap-x-3 gap-y-3 sm:gap-x-4 sm:gap-y-4 shadow-xs">
            <div className="col-span-2 flex items-center gap-2">
              <span className="flex h-6 w-6 items-center justify-center rounded-md bg-emerald-50 text-emerald-600"><MapPin className="h-3.5 w-3.5" /></span>
              <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-700">Location</h3>
            </div>

            {/* Address */}
            <div className="col-span-2 space-y-1.5 min-w-0">
              <Label className="text-xs sm:text-sm">Address</Label>
              <Input
                value={formData.address}
                onChange={(e) =>
                  setFormData({ ...formData, address: e.target.value })
                }
                placeholder="Full Street address"
              />
            </div>

            {/* Location Number */}
            <div className="space-y-1.5 min-w-0">
              <Label className="text-xs sm:text-sm">Location Number</Label>
              <Input
                value={formData.locationNumber ?? ""}
                onChange={(e) =>
                  setFormData({ ...formData, locationNumber: e.target.value })
                }
                placeholder="e.g. LOC-001"
              />
            </div>

            {/* Route Dropdown */}
            <div className="space-y-1.5 min-w-0">
              <Label className="flex items-center gap-1.5 text-xs sm:text-sm">
                <MapPin className="w-3 h-3" /> Route / Area
              </Label>
              <Select
                value={formData.route}
                onValueChange={(val) =>
                  setFormData({ ...formData, route: val })
                }
              >
                <SelectTrigger className="w-full">
                  <SelectValue
                    placeholder={loading ? "Loading..." : "Select Route"}
                  />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="General">General</SelectItem>
                  {routes
                    .filter((r) => r.name !== "General")
                    .map((r) => (
                      <SelectItem key={r.id} value={r.name}>
                        {r.name}
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
            </div>

            {/* Latitude & Longitude */}
            <div className="space-y-1.5 min-w-0">
              <Label className="text-xs sm:text-sm">Latitude</Label>
              <Input
                type="number"
                step="any"
                value={formData.latitude ?? ""}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    latitude: e.target.value !== "" ? parseFloat(e.target.value) : null,
                  })
                }
                placeholder="e.g. 7.8731"
              />
            </div>

            <div className="space-y-1.5 min-w-0">
              <Label className="text-xs sm:text-sm">Longitude</Label>
              <Input
                type="number"
                step="any"
                value={formData.longitude ?? ""}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    longitude: e.target.value !== "" ? parseFloat(e.target.value) : null,
                  })
                }
                placeholder="e.g. 80.7718"
              />
            </div>

            {/* GPS */}
            <div className="col-span-2">
              <UseLocationButton
                onLocate={(lat, lng) => setFormData({ ...formData, latitude: lat, longitude: lng })}
              />
            </div>

            </section>

            <section className="rounded-xl border bg-white p-3 sm:p-4 grid grid-cols-2 gap-x-3 gap-y-3 sm:gap-x-4 sm:gap-y-4 shadow-xs">
            <div className="col-span-2 flex items-center gap-2">
              <span className="flex h-6 w-6 items-center justify-center rounded-md bg-amber-50 text-amber-600"><Wallet className="h-3.5 w-3.5" /></span>
              <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-700">Account</h3>
            </div>

            {/* Credit Limit */}
            <div className="space-y-1.5 min-w-0">
              <Label className="text-xs sm:text-sm">Credit Limit (LKR)</Label>
              <Input
                inputMode="numeric"
                type="number"
                min="0"
                value={formData.creditLimit}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    creditLimit: parseFloat(e.target.value) || 0,
                  })
                }
              />
            </div>

            {/* Status */}
            <div className="space-y-1.5 min-w-0">
              <Label className="text-xs sm:text-sm">Status</Label>
              <Select
                value={formData.status}
                onValueChange={(v) =>
                  setFormData({ ...formData, status: v as CustomerStatus })
                }
              >
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="Active">Active</SelectItem>
                  <SelectItem value="Inactive">Inactive</SelectItem>
                  <SelectItem value="Blocked">Blocked</SelectItem>
                </SelectContent>
              </Select>
            </div>
            </section>
          </div>

          <DialogFooter className="shrink-0 border-t bg-white px-4 py-3 sm:px-6 grid grid-cols-2 gap-2 sm:flex sm:justify-end">
            <Button variant="outline" onClick={() => setIsAddDialogOpen(false)}>
              Cancel
            </Button>
            <Button onClick={onSave}>
              {selectedCustomer ? "Update Customer" : "Add Customer"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation */}
      <Dialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete Customer?</DialogTitle>
            <DialogDescription>
              Are you sure you want to delete{" "}
              <strong>{selectedCustomer?.shopName}</strong>? This action cannot
              be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setIsDeleteDialogOpen(false)}
            >
              Cancel
            </Button>
            <Button variant="destructive" onClick={onDeleteConfirm}>
              Delete Customer
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
