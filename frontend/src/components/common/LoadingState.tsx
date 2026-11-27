import { Loader2 } from 'lucide-react';

export function LoadingState({ message = 'Loading data from server...' }: { message?: string }) {
  return (
    <div className="flex flex-col items-center justify-center py-12 text-slate-500">
      <Loader2 className="h-7 w-7 animate-spin text-indigo-600" />
      <p className="mt-3 text-sm font-medium">{message}</p>
    </div>
  );
}

