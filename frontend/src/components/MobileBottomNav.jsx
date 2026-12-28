import { NavLink } from 'react-router-dom';
import { Compass, CalendarPlus, Wallet, MapPin, Sparkles } from 'lucide-react';

const tabs = [
  { to: '/destinations', label: 'Explore', icon: Compass },
  { to: '/budget', label: 'Budget', icon: Wallet },
  { to: '/itinerary', label: 'Plan Trip', icon: CalendarPlus, primary: true },
  { to: '/maps-weather', label: 'Maps', icon: MapPin },
  { to: '/chatbot', label: 'Ask AI', icon: Sparkles },
];

export default function MobileBottomNav() {
  return (
    <nav
      aria-label="Mobile bottom navigation"
      className="fixed bottom-0 left-0 right-0 z-40 border-t border-[#E8E4DC] backdrop-blur-md shadow-[0_-6px_24px_-8px_rgba(15,23,42,0.1)] pb-safe lg:hidden"
      style={{ backgroundColor: 'rgba(250, 249, 246, 0.94)' }}
    >
      <div className="mx-auto grid max-w-lg grid-cols-5 items-end px-2 pt-1.5">
        {tabs.map(({ to, label, icon: Icon, primary }) =>
          primary ? (
            <NavLink
              key={to}
              to={to}
              className="flex flex-col items-center justify-center pb-0.5 transition-transform active:scale-90"
            >
              <span className="-mt-5 flex h-12 w-12 items-center justify-center rounded-full bg-[#0D5C54] text-white shadow-lg ring-4 ring-[#FAF9F6]">
                <Icon className="h-5 w-5" />
              </span>
              <span className="mt-1 text-[10px] font-semibold text-[#0D5C54]">{label}</span>
            </NavLink>
          ) : (
            <NavLink
              key={to}
              to={to}
              className={({ isActive }) =>
                `flex flex-col items-center justify-center gap-0.5 rounded-xl py-1.5 text-[10px] font-medium transition-all duration-150 active:scale-90 ${
                  isActive ? 'text-[#0D5C54] font-semibold' : 'text-[#57534E] hover:text-[#0F172A]'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  <span
                    className={`flex h-7 w-10 items-center justify-center rounded-full transition ${
                      isActive ? 'bg-[#EAF4F2] text-[#0D5C54]' : ''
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
