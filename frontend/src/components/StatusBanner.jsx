import { Info } from 'lucide-react';

export default function StatusBanner({ phase, message }) {
  return (
    <div className="mb-6 flex items-start gap-3 rounded-2xl border border-navy-100 bg-navy-50/70 px-4 py-3.5 text-sm text-navy-900">
      <Info className="mt-0.5 h-4 w-4 shrink-0 text-navy-600" />
      <p>
        <span className="font-semibold">{phase}:</span> {message}
      </p>
    </div>
  );
}
