import { Link } from 'react-router-dom';
import { Compass } from 'lucide-react';

export default function Footer() {
  return (
    <footer className="border-t border-slate-100 bg-navy-950 text-slate-300">
      <div className="mx-auto grid max-w-7xl gap-8 px-4 py-12 sm:grid-cols-2 sm:px-6 lg:grid-cols-4 lg:px-8">
        <div>
          <Link to="/" className="flex items-center gap-2 text-white">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-navy-700">
              <Compass className="h-5 w-5" />
            </span>
            <span className="font-display text-lg font-bold">VoyageAI</span>
          </Link>
          <p className="mt-3 text-sm leading-relaxed text-slate-400">
            Plan smarter trips, discover places that fit your style, and travel with confidence.
          </p>
        </div>

        <div>
          <h4 className="text-sm font-semibold uppercase tracking-wider text-white">Discover</h4>
          <ul className="mt-3 space-y-2 text-sm">
            <li><Link to="/destinations" className="hover:text-white">Explore Places</Link></li>
            <li><Link to="/recommendations" className="hover:text-white">Smart Picks</Link></li>
            <li><Link to="/itinerary" className="hover:text-white">Trip Planner</Link></li>
            <li><Link to="/budget" className="hover:text-white">Budget Planner</Link></li>
          </ul>
        </div>

        <div>
          <h4 className="text-sm font-semibold uppercase tracking-wider text-white">Travel Tools</h4>
          <ul className="mt-3 space-y-2 text-sm">
            <li><Link to="/maps-weather" className="hover:text-white">Maps & Weather</Link></li>
            <li><Link to="/chatbot" className="hover:text-white">Ask AI Assistant</Link></li>
            <li><Link to="/image-recognition" className="hover:text-white">Photo Finder</Link></li>
            <li><Link to="/analytics" className="hover:text-white">Travel Insights</Link></li>
          </ul>
        </div>

        <div>
          <h4 className="text-sm font-semibold uppercase tracking-wider text-white">Account</h4>
          <ul className="mt-3 space-y-2 text-sm">
            <li><Link to="/login" className="hover:text-white">Sign In</Link></li>
            <li><Link to="/register" className="hover:text-white">Create Account</Link></li>
            <li><Link to="/dashboard" className="hover:text-white">My Dashboard</Link></li>
            <li><Link to="/profile" className="hover:text-white">Saved Trips</Link></li>
          </ul>
        </div>
      </div>

      <div className="border-t border-navy-800 px-4 py-5 text-center text-xs text-slate-400">
        © {new Date().getFullYear()} <span className="font-semibold text-white">Narendra Gopavarapu</span> — VoyageAI. All rights reserved.
      </div>
    </footer>
  );
}
