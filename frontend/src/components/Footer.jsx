import { Link } from 'react-router-dom';
import { Compass } from 'lucide-react';

export default function Footer() {
  return (
    <footer className="border-t border-[#E8E4DC] bg-[#FAF9F6] text-[#57534E]">
      <div className="mx-auto grid max-w-[1320px] gap-10 px-4 py-14 sm:grid-cols-2 sm:px-6 lg:grid-cols-4 lg:px-8">
        <div>
          <Link to="/" className="flex items-center gap-2.5 text-[#0F172A]">
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#0D5C54] text-white">
              <Compass className="h-[18px] w-[18px]" />
            </span>
            <span className="text-[19px] font-bold tracking-tight">
              Voyage<span className="font-editorial text-[23px] font-normal italic text-[#0D5C54]">AI</span>
            </span>
          </Link>
          <p className="mt-4 max-w-xs text-sm leading-relaxed text-[#57534E]">
            Thoughtful itineraries, honest rupee budgets, and real places—crafted to take the stress
            out of every journey.
          </p>
        </div>

        <div>
          <h4 className="text-xs font-semibold uppercase tracking-[0.12em] text-[#0F172A]">
            Discover
          </h4>
          <ul className="mt-4 space-y-2.5 text-sm">
            <li><Link to="/destinations" className="transition hover:text-[#0D5C54]">Explore Places</Link></li>
            <li><Link to="/recommendations" className="transition hover:text-[#0D5C54]">Smart Picks</Link></li>
            <li><Link to="/itinerary" className="transition hover:text-[#0D5C54]">Trip Planner</Link></li>
            <li><Link to="/budget" className="transition hover:text-[#0D5C54]">Budget Calculator</Link></li>
          </ul>
        </div>

        <div>
          <h4 className="text-xs font-semibold uppercase tracking-[0.12em] text-[#0F172A]">
            Travel Tools
          </h4>
          <ul className="mt-4 space-y-2.5 text-sm">
            <li><Link to="/maps-weather" className="transition hover:text-[#0D5C54]">Maps &amp; Weather</Link></li>
            <li><Link to="/chatbot" className="transition hover:text-[#0D5C54]">Ask AI Assistant</Link></li>
            <li><Link to="/image-recognition" className="transition hover:text-[#0D5C54]">Photo Place Finder</Link></li>
            <li><Link to="/analytics" className="transition hover:text-[#0D5C54]">Travel Insights</Link></li>
          </ul>
        </div>

        <div>
          <h4 className="text-xs font-semibold uppercase tracking-[0.12em] text-[#0F172A]">
            Account
          </h4>
          <ul className="mt-4 space-y-2.5 text-sm">
            <li><Link to="/login" className="transition hover:text-[#0D5C54]">Sign In</Link></li>
            <li><Link to="/register" className="transition hover:text-[#0D5C54]">Create Account</Link></li>
            <li><Link to="/dashboard" className="transition hover:text-[#0D5C54]">My Dashboard</Link></li>
            <li><Link to="/profile" className="transition hover:text-[#0D5C54]">Saved Trips</Link></li>
          </ul>
        </div>
      </div>

      <div className="border-t border-[#E8E4DC] px-4 py-6 text-center text-xs text-[#57534E]">
        © {new Date().getFullYear()}{' '}
        <span className="font-semibold text-[#0F172A]">Narendra Gopavarapu</span> — VoyageAI. All rights reserved.
      </div>
    </footer>
  );
}
