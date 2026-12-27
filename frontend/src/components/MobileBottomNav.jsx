import { NavLink } from 'react-router-dom';
import { Home, Compass, CalendarPlus, Sparkles, LayoutDashboard } from 'lucide-react';

const tabs = [
  { to: '/', label: 'Home', icon: Home, end: true },
  { to: '/destinations', label: 'Explore', icon: Compass },
  { to: '/itinerary', label: 'Plan Trip', icon: CalendarPlus, primary: true },
  { to: '/chatbot', label: 'Ask AI', icon: Sparkles },
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
];

export default function MobileBottomNav() {
  return (
    <nav
      aria-label="Mobile bottom navigation"
      className="fixed bottom-0 left-0 right-0 z-50 border-t border-slate-200 bg-white/95 backdrop-blur-md shadow-[0_-4px_20px_-4px_rgba(15,31,58,0.08)] pb-safe lg:hidden"
    >
      <div className="mx-auto grid max-w-lg grid-cols-5 items-end px-2 pt-1.5">
        {tabs.map(({ to, label, icon: Icon, end, primary }) =>
          primary ? (
            <NavLink
              key={to}
              to={to}
              className="flex flex-col items-center justify-center pb-0.5 transition-transform active:scale-90"
            >
              <span className="-mt-5 flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-teal-500 to-navy-900 text-white shadow-lg ring-4 ring-white">
                <Icon className="h-5 w-5" />
              </span>
              <span className="mt-1 text-[10px] font-bold text-navy-900">{label}</span>
            </NavLink>
          ) : (
            <NavLink
              key={to}
              to={to}
              end={Boolean(end)}
              className={({ isActive }) =>
                `flex flex-col items-center justify-center gap-0.5 rounded-xl py-1.5 text-[10px] font-semibold transition-all duration-150 active:scale-90 ${
                  isActive ? 'text-navy-900' : 'text-slate-400 hover:text-navy-700'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  <span
                    className={`flex h-7 w-10 items-center justify-center rounded-full transition ${
                      isActive ? 'bg-navy-100 text-navy-900' : ''
                    }`}
                  >
                    <Icon className="h-[18px] w-[18px]" />
                  </span>
                  <span>{label}</span>
                </>
              )}
            </NavLink>
          )
        )}
      </div>
    </nav>
  );
}
