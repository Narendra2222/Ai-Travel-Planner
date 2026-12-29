import { Link } from 'react-router-dom';
import { Compass } from 'lucide-react';

export default function Footer() {
  return (
    <footer className="border-t border-[#E8E4DC] bg-[#FAF9F6] text-[#57534E]">
      <div className="mx-auto flex max-w-[1320px] flex-col items-center justify-between gap-1.5 px-3 py-2.5 sm:px-5 md:flex-row md:py-4 lg:px-6">
        <Link to="/" className="hidden items-center gap-2 text-[#0F172A] md:flex">
          <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#0D5C54] text-white">
            <Compass className="h-3.5 w-3.5" />
          </span>
          <span className="text-sm font-bold tracking-tight">
            Travel
            <span className="font-editorial ml-0.5 text-[17px] font-normal italic tracking-normal text-[#0D5C54]">
              AI
            </span>
          </span>
        </Link>

        {/* Hide duplicate link row on mobile where MobileBottomNav & menu already provide navigation */}
        <nav
          aria-label="Footer navigation"
          className="hidden flex-wrap items-center justify-center gap-x-5 gap-y-2 text-xs font-medium md:flex"
        >
          <Link to="/destinations" className="transition hover:text-[#0D5C54]">Explore</Link>
          <Link to="/itinerary" className="transition hover:text-[#0D5C54]">Trip Planner</Link>
          <Link to="/budget" className="transition hover:text-[#0D5C54]">Budget</Link>
          <Link to="/maps-weather" className="transition hover:text-[#0D5C54]">Maps &amp; Weather</Link>
          <Link to="/chatbot" className="transition hover:text-[#0D5C54]">Ask AI</Link>
        </nav>

        <p className="text-center text-xs text-[#57534E]">
          © {new Date().getFullYear()}{' '}
          <span className="font-semibold text-[#0F172A]">Narendra Gopavarapu</span> — TravelAI. All rights reserved.
        </p>
      </div>
    </footer>
  );
}
