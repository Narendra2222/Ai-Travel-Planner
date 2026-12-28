import { Info } from 'lucide-react';

export default function StatusBanner({ phase, message }) {
  return (
    <div className="mb-6 flex items-start gap-3 rounded-2xl border border-[#D2E7E3] bg-[#EAF4F2]/70 px-4 py-3.5 text-sm text-[#0F172A]">
      <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#0D5C54]" />
      <p>
        <span className="font-semibold text-[#0D5C54]">{phase}:</span> {message}
      </p>
    </div>
  );
}
