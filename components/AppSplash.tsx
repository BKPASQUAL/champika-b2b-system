// Opening screen for the installed app (PWA): the CH mark on white for a
// moment, then it fades away. Pure CSS, no JavaScript, and it only shows when
// the app runs installed (display-mode: standalone), never in a browser tab.
// Styles: .app-splash in app/globals.css
export function AppSplash() {
  return (
    <div className="app-splash" aria-hidden="true">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/ch-mark-hd.png" alt="" className="app-splash-mark" />
      <div className="app-splash-bar">
        <span />
      </div>
    </div>
  );
}

// The same CH mark with a loading bar, for page loading screens
export function ChLoader({ fullScreen = true }: { fullScreen?: boolean }) {
  return (
    <div
      className={
        fullScreen
          ? "fixed inset-0 z-50 flex flex-col items-center justify-center bg-white"
          : "flex flex-col items-center justify-center py-24"
      }
      role="status"
      aria-label="Loading"
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/ch-mark-hd.png" alt="" className="ch-loader-mark w-24 sm:w-28" />
      <div className="app-splash-bar">
        <span />
      </div>
    </div>
  );
}
