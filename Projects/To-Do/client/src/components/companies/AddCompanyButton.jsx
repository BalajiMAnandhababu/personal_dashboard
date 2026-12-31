import { useState } from 'react';
import { api } from '../../lib/api.js';
import { COMPANIES_CHANGED } from '../../hooks/useCompanies.js';

const COLORS = ['#185FA5', '#854F0B', '#0F6E56', '#993C1D', '#534AB7', '#888780', '#B4235A', '#0E7490'];

function AddCompanyModal({ onClose }) {
  const [name, setName]   = useState('');
  const [color, setColor] = useState(COLORS[0]);
  const [busy, setBusy]   = useState(false);
  const [error, setError] = useState('');

  const submit = async (e) => {
    e.preventDefault();
    if (!name.trim() || busy) return;
    setBusy(true); setError('');
    try {
      await api.companies.create({ name: name.trim(), color });
      window.dispatchEvent(new Event(COMPANIES_CHANGED));
      onClose();
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/60 p-4" onClick={onClose}>
      <form onSubmit={submit} onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => e.key === 'Escape' && onClose()}
        className="w-full max-w-sm bg-slate-900 border border-slate-700 rounded-xl p-5 shadow-xl text-left">
        <h3 className="text-sm font-semibold text-slate-100 mb-3">New company</h3>
        <input autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="Company name"
          maxLength={60} aria-label="Company name"
          className="w-full rounded-lg bg-slate-800 border border-slate-700 px-3 py-2 text-sm text-slate-100 placeholder-slate-600 focus:outline-none focus:border-indigo-500" />
        <div className="mt-3 flex gap-2">
          {COLORS.map((c) => (
            <button key={c} type="button" onClick={() => setColor(c)} aria-label={`Colour ${c}`} aria-pressed={color === c}
              className={`w-6 h-6 rounded-full ${color === c ? 'ring-2 ring-white ring-offset-2 ring-offset-slate-900' : ''}`}
              style={{ backgroundColor: c }} />
          ))}
        </div>
        {error && <p className="mt-3 text-xs text-red-400">{error}</p>}
        <div className="mt-4 flex justify-end gap-2">
          <button type="button" onClick={onClose} className="px-3 py-1.5 rounded-lg text-xs text-slate-400 hover:text-white">Cancel</button>
          <button type="submit" disabled={!name.trim() || busy}
            className="px-4 py-1.5 rounded-lg text-xs font-medium bg-indigo-600 hover:bg-indigo-500 text-white disabled:opacity-50">
            Add company
          </button>
        </div>
      </form>
    </div>
  );
}

export default function AddCompanyButton({ className, children }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} aria-label="Add company" title="Add company" className={className}>
        {children}
      </button>
      {open && <AddCompanyModal onClose={() => setOpen(false)} />}
    </>
  );
}
