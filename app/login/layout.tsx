import { AppSplash } from "@/components/AppSplash";

// Staff app only (not the shop websites): CH opening screen when the app is
// installed and opened from the home screen.
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <AppSplash />
      {children}
    </>
  );
}
