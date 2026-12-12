"use client";

// Fills latitude / longitude from the device GPS (handy for reps at the shop).

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Crosshair, Loader2 } from "lucide-react";
import { toast } from "sonner";

export function UseLocationButton({
  onLocate,
}: {
  onLocate: (latitude: number, longitude: number) => void;
}) {
  const [busy, setBusy] = useState(false);

  const locate = () => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      toast.error("Location is not available on this device");
      return;
    }
    setBusy(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setBusy(false);
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        onLocate(lat, lng);
        toast.success(`Location set (±${Math.round(pos.coords.accuracy)} m)`);
      },
      (err) => {
        setBusy(false);
        toast.error(
          err.code === err.PERMISSION_DENIED
            ? "Location permission denied — allow it in your browser settings"
            : "Could not get your location, try again"
        );
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
    );
  };

  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      onClick={locate}
      disabled={busy}
      className="w-full h-9 text-xs text-blue-700 border-blue-200 hover:bg-blue-50"
    >
      {busy ? <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" /> : <Crosshair className="w-3.5 h-3.5 mr-1.5" />}
      {busy ? "Getting location…" : "Use my current location"}
    </Button>
  );
}
