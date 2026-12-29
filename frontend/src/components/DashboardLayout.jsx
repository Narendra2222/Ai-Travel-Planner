import Navbar from './Navbar';
import Footer from './Footer';
import MobileBottomNav from './MobileBottomNav';

/**
 * Unified top-navbar layout shell shared by every inner page.
 * Replaces the old 14-item left sidebar and ensures one subtle footer pinned cleanly at the bottom.
 */
export default function DashboardLayout({ title, subtitle, actions, children }) {
  return (
    <div className="flex min-h-screen flex-col bg-[#FAF9F6] text-[#0F172A]">
      <Navbar />

      <main className="mx-auto w-full max-w-[1320px] flex-1 px-4 pb-20 pt-4 sm:px-5 sm:pt-5 lg:px-6 lg:pb-10 lg:pt-6">
        {(title || subtitle || actions) && (
          <div className="mb-4 flex flex-wrap items-end justify-between gap-2.5 border-b border-[#E8E4DC]/80 pb-3 sm:mb-5 sm:gap-3 sm:pb-4">
            <div className="min-w-0">
              {title && (
                <h1 className="font-display text-xl font-bold tracking-tight text-[#0F172A] sm:text-2xl lg:text-[28px] lg:leading-tight">
                  {title}
                </h1>
              )}
              {subtitle && (
                <p className="mt-0.5 max-w-2xl text-[12.5px] leading-snug text-[#57534E] sm:text-[13.5px]">
                  {subtitle}
                </p>
              )}
            </div>
            {actions && <div className="flex shrink-0 flex-wrap items-center gap-1.5">{actions}</div>}
          </div>
        )}

        <div className="min-w-0 animate-fade-in-up">{children}</div>
      </main>

      <div className="mt-auto pb-20 lg:pb-0">
        <Footer />
      </div>
      <MobileBottomNav />
    </div>
  );
}
