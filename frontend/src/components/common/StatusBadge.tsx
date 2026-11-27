const VARIANT_CLASSES: Record<string, string> = {
  success: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  resolved: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  published: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  partial: 'bg-amber-50 text-amber-700 border-amber-200',
  draft: 'bg-slate-100 text-slate-700 border-slate-200',
  running: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  failed: 'bg-red-50 text-red-700 border-red-200',
};

export function StatusBadge({ status }: { status: string }) {
  const key = status.toLowerCase();
  const classes =
    VARIANT_CLASSES[key] || 'bg-slate-100 text-slate-700 border-slate-200';
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium capitalize ${classes}`}
    >
      {status.replace(/_/g, ' ')}
    </span>
  );
}

