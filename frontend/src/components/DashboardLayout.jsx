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

      <main className="mx-auto w-full max-w-[1320px] flex-1 px-4 pb-24 pt-5 sm:px-6 sm:pt-8 lg:px-8 lg:pb-16 lg:pt-10">
        {(title || subtitle || actions) && (
          <div className="mb-6 flex flex-wrap items-end justify-between gap-3 border-b border-[#E8E4DC]/80 pb-4 sm:mb-8 sm:gap-4 sm:pb-6">
            <div className="min-w-0">
              {title && (
                <h1 className="text-2xl font-bold tracking-tight text-[#0F172A] sm:text-3xl lg:text-4xl">
                  {title}
                </h1>
              )}
              {subtitle && (
                <p className="mt-1 max-w-2xl text-[13px] leading-relaxed text-[#57534E] sm:mt-1.5 sm:text-[15px]">
                  {subtitle}
                </p>
              )}
            </div>
            {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
          </div>
        )}

        <div className="min-w-0 animate-fade-in-up">{children}</div>
      </main>

      <div className="mt-auto pb-16 lg:pb-0">
        <Footer />
      </div>
      <MobileBottomNav />
    </div>
  );
}
