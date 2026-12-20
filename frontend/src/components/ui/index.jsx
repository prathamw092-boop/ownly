import { AlertCircle, Loader2, Search, Inbox } from 'lucide-react';

export function Button({ children, variant = 'primary', className = '', ...props }) {
  const styles =
    variant === 'primary'
      ? 'bg-[#193B29] text-white hover:bg-[#122B1E]'
      : variant === 'danger'
        ? 'bg-red-800 text-white hover:bg-red-900'
        : 'bg-white text-[#171916] border border-[#E2DFD7] hover:border-[#171916]';

  return (
    <button
      className={`px-4 py-2 text-xs font-medium transition-colors disabled:opacity-50 cursor-pointer inline-flex items-center justify-center gap-2 ${styles} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}

export function Input({ label, error, className = '', ...props }) {
  return (
    <div className="space-y-1">
      {label && <label className="block text-xs font-medium text-[#888A80]">{label}</label>}
      <input
        className={`w-full px-3 py-2 text-xs border border-[#E2DFD7] bg-[#F5F1E9] text-[#171916] focus:outline-none focus:border-[#193B29] ${className}`}
        {...props}
      />
      {error && <p className="text-[11px] text-red-700">{error}</p>}
    </div>
  );
}

export function Toggle({ checked, onChange, label }) {
  return (
    <label className="inline-flex items-center gap-2.5 cursor-pointer select-none">
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`w-9 h-5 p-0.5 transition-colors ${checked ? 'bg-[#193B29]' : 'bg-[#D5D3CA]'}`}
      >
        <span
          className={`block w-4 h-4 bg-white transition-transform ${checked ? 'translate-x-4' : 'translate-x-0'}`}
        />
      </button>
      {label && <span className="text-xs text-[#171916]">{label}</span>}
    </label>
  );
}

export function StatusLabel({ status, tone = 'neutral' }) {
  const tones = {
    success: 'bg-[#E8F0EC] text-[#193B29] border-[#193B29]/20',
    warning: 'bg-amber-50 text-amber-800 border-amber-200',
    danger: 'bg-red-50 text-red-800 border-red-200',
    neutral: 'bg-[#F5F1E9] text-[#888A80] border-[#E2DFD7]',
  };
  return (
    <span className={`inline-block px-2 py-0.5 text-[11px] font-mono uppercase border ${tones[tone] || tones.neutral}`}>
      {status}
    </span>
  );
}

export function SearchBar({ value, onChange, placeholder = 'Search...' }) {
  return (
    <div className="relative">
      <Search className="w-3.5 h-3.5 text-[#888A80] absolute left-3 top-1/2 -translate-y-1/2" />
      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="pl-8 pr-3 py-1.5 text-xs border border-[#E2DFD7] bg-white text-[#171916] focus:outline-none focus:border-[#193B29]"
      />
    </div>
  );
}

export function LoadingState({ message = 'Loading...' }) {
  return (
    <div className="p-10 border border-[#E2DFD7] bg-white flex items-center justify-center gap-2.5 text-xs text-[#888A80]">
      <Loader2 className="w-4 h-4 animate-spin text-[#193B29]" />
      <span>{message}</span>
    </div>
  );
}

export function ErrorState({ message }) {
  return (
    <div className="p-4 border border-red-300 bg-red-50 text-xs text-red-800 flex items-center gap-2">
      <AlertCircle className="w-4 h-4 shrink-0" />
      <span>{message}</span>
    </div>
  );
}

export function EmptyState({ title, description, action }) {
  return (
    <div className="p-10 border border-[#E2DFD7] bg-white text-center space-y-2">
      <Inbox className="w-6 h-6 text-[#888A80] mx-auto" strokeWidth={1.5} />
      <h3 className="text-sm font-medium text-[#171916]">{title}</h3>
      <p className="text-xs text-[#888A80] max-w-md mx-auto">{description}</p>
      {action && <div className="pt-2">{action}</div>}
    </div>
  );
}

export function Modal({ open, title, onClose, children }) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
      <div className="bg-white border border-[#E2DFD7] max-w-md w-full p-6 space-y-4">
        <div className="flex items-center justify-between border-b border-[#E2DFD7] pb-3">
          <h3 className="text-sm font-medium text-[#171916]">{title}</h3>
          <button onClick={onClose} className="text-xs text-[#888A80] hover:text-[#171916] cursor-pointer">
            Close
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
