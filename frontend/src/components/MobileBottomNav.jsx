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
      className="fixed bottom-0 left-0 right-0 z-40 border-t border-[#E8E4DC] backdrop-blur-md shadow-[0_-6px_24px_-8px_rgba(15,23,42,0.1)] pb-safe lg:hidden"
      style={{ backgroundColor: 'rgba(250, 249, 246, 0.94)' }}
    >
      <div className="mx-auto grid max-w-lg grid-cols-5 items-end px-1.5 pt-1">
        {tabs.map(({ to, label, icon: Icon, end, primary }) =>
          primary ? (
            <NavLink
              key={to}
              to={to}
              className="flex flex-col items-center justify-center pb-0.5 transition-transform active:scale-90"
            >
              <span className="-mt-3.5 flex h-10 w-10 items-center justify-center rounded-full bg-[#0D5C54] text-white shadow-md ring-[3px] ring-[#FAF9F6]">
                <Icon className="h-[18px] w-[18px]" />
              </span>
              <span className="mt-0.5 text-[11px] font-semibold leading-none text-[#0D5C54]">{label}</span>
            </NavLink>
          ) : (
            <NavLink
              key={to}
              to={to}
              end={Boolean(end)}
              className={({ isActive }) =>
                `flex flex-col items-center justify-center gap-0.5 rounded-xl py-1 text-[11px] font-medium leading-none transition-all duration-150 active:scale-90 ${
                  isActive ? 'text-[#0D5C54] font-semibold' : 'text-[#57534E] hover:text-[#0F172A]'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  <span
                    className={`flex h-6 w-8 items-center justify-center rounded-full transition ${
                      isActive ? 'bg-[#EAF4F2] text-[#0D5C54]' : ''
                    }`}
                  >
                    <Icon className="h-[16px] w-[16px]" />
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
