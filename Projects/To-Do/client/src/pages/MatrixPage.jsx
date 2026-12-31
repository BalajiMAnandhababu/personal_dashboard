import { useState, useEffect, useMemo, useCallback, Fragment } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api } from '../lib/api.js';
import { useCompanies } from '../hooks/useCompanies.js';
import { usePeople } from '../hooks/usePeople.js';
import { useKeyboardShortcuts } from '../hooks/useKeyboardShortcuts.js';
import TaskDetailPanel from '../components/tasks/TaskDetailPanel.jsx';

// ── Date helpers (local time — avoid toISOString, it shifts the day in IST) ──

const pad = (n) => String(n).padStart(2, '0');
const ymd = (y, m, d) => `${y}-${pad(m + 1)}-${pad(d)}`;
const todayStr = () => { const d = new Date(); return ymd(d.getFullYear(), d.getMonth(), d.getDate()); };
const MONTH_FMT = new Intl.DateTimeFormat('en-IN', { month: 'long', year: 'numeric' });
const DAY_FMT = new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: 'short' }); // 01 Dec

function monthDays(year, month) {
  const count = new Date(year, month + 1, 0).getDate();
  return Array.from({ length: count }, (_, i) => {
    const date = new Date(year, month, i + 1);
    return {
      key: ymd(year, month, i + 1),
      label: DAY_FMT.format(date).replace(' ', '-'),
      weekend: date.getDay() === 0 || date.getDay() === 6,
    };
  });
}

// ── Note editor modal ────────────────────────────────────────────────────────

function NoteModal({ task, day, existing, onSave, onRemove, onClose }) {
  const [note, setNote] = useState(existing?.note ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  async function run(fn) {
    setBusy(true); setError('');
    try { await fn(); onClose(); }
    catch (e) { setError(e.message); setBusy(false); }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" onClick={onClose}>
      <div className="w-full max-w-md bg-slate-900 border border-slate-700 rounded-xl p-5 shadow-xl" onClick={(e) => e.stopPropagation()}>
        <p className="text-[10px] uppercase tracking-widest text-slate-500">{day.label}</p>
        <h3 className="text-sm font-semibold text-slate-100 mt-1 mb-3">{task.title}</h3>
        <label className="text-xs text-slate-400">Work done on this day</label>
        <textarea
          autoFocus
          rows={5}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="What was done on this task today?"
          className="mt-1 w-full rounded-lg bg-slate-800 border border-slate-700 px-3 py-2 text-sm text-slate-100 placeholder-slate-600 focus:outline-none focus:border-indigo-500"
        />
        {error && <p className="mt-2 text-xs text-red-400">{error}</p>}
        <div className="mt-4 flex items-center gap-2">
          {existing && (
            <button disabled={busy} onClick={() => run(onRemove)}
              className="px-3 py-1.5 rounded-lg text-xs text-red-400 hover:bg-red-950/40 disabled:opacity-50">
              Remove X
            </button>
          )}
          <div className="flex-1" />
          <button disabled={busy} onClick={onClose}
            className="px-3 py-1.5 rounded-lg text-xs text-slate-400 hover:text-white">Cancel</button>
          <button disabled={busy} onClick={() => run(() => onSave(note))}
            className="px-4 py-1.5 rounded-lg text-xs font-medium bg-indigo-600 hover:bg-indigo-500 text-white disabled:opacity-50">
            {existing ? 'Update' : 'Mark done'}
          </button>
        </div>
      </div>
    </div>
  );
}

// ── Page ─────────────────────────────────────────────────────────────────────

export default function MatrixPage() {
  const now = new Date();
  const [cursor, setCursor] = useState({ year: now.getFullYear(), month: now.getMonth() });
  const [data, setData] = useState({ tasks: [], logs: [] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [tip, setTip] = useState(null);      // { x, y, title, date, note }
  const [editing, setEditing] = useState(null); // { task, day }

  // The open task lives in the URL (?task=id), so task names are real, shareable links
  const [searchParams, setSearchParams] = useSearchParams();
  const openTaskId = searchParams.get('task');
  const closeTask = useCallback(() => setSearchParams({}), [setSearchParams]);
  const { companies } = useCompanies();
  const { people }    = usePeople();
  useKeyboardShortcuts({ 'Escape': () => openTaskId && closeTask() });

  const days = useMemo(() => monthDays(cursor.year, cursor.month), [cursor]);
  const today = todayStr();

  const load = useCallback(async () => {
    setError('');
    try {
      setData(await api.workLogs.matrix(days[0].key, days[days.length - 1].key));
    } catch (e) { setError(e.message); }
    finally { setLoading(false); }
  }, [days]);

  useEffect(() => { setLoading(true); load(); }, [load]);

  // key "taskId|date" → log
  const logMap = useMemo(() => {
    const m = new Map();
    for (const l of data.logs) m.set(`${l.task_id}|${l.work_date}`, l);
    return m;
  }, [data.logs]);

  // Tasks grouped under their company (A–Z), with unassigned ones last
  const groups = useMemo(() => {
    const byId = new Map();
    for (const task of data.tasks) {
      const id = task.company?.id ?? 'none';
      if (!byId.has(id)) {
        byId.set(id, { id, name: task.company?.name ?? 'No company', color: task.company?.color ?? '#475569', tasks: [] });
      }
      byId.get(id).tasks.push(task);
    }
    return [...byId.values()].sort((a, b) =>
      (a.id === 'none') - (b.id === 'none') || a.name.localeCompare(b.name));
  }, [data.tasks]);

  const [collapsed, setCollapsed] = useState(() => new Set());
  const toggleGroup = (id) =>
    setCollapsed((prev) => { const n = new Set(prev); n.has(id) ? n.delete(id) : n.add(id); return n; });

  function shift(delta) {
    setCursor(({ year, month }) => {
      const d = new Date(year, month + delta, 1);
      return { year: d.getFullYear(), month: d.getMonth() };
    });
  }

  function showTip(e, task, day, log) {
    const r = e.currentTarget.getBoundingClientRect();
    setTip({
      x: Math.min(Math.max(r.left + r.width / 2, 150), window.innerWidth - 150),
      y: r.bottom + 6,
      title: task.title, date: day.label, note: log?.note,
    });
  }

  const saveNote = (task, day) => async (note) => {
    await api.workLogs.save(task.id, day.key, note);
    await load();
  };
  const removeNote = (task, day) => async () => {
    await api.workLogs.remove(task.id, day.key);
    await load();
  };

  return (
    <div className="p-4 md:p-6">
      <div className="flex flex-wrap items-center gap-3 mb-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-100">Open Tasks Matrix</h2>
          <p className="text-xs text-slate-500">
            X = work done on that day. Hover for the note, click a cell to add or edit.
          </p>
        </div>
        <div className="flex-1" />
        <div className="flex flex-wrap items-center gap-1">
          <button onClick={() => setCollapsed(new Set())}
            className="px-3 py-1.5 rounded-lg bg-slate-800 text-xs text-slate-300 hover:text-white">Expand all</button>
          <button onClick={() => setCollapsed(new Set(groups.map((g) => g.id)))}
            className="mr-3 px-3 py-1.5 rounded-lg bg-slate-800 text-xs text-slate-300 hover:text-white">Collapse all</button>
          <button onClick={() => shift(-1)} aria-label="Previous month"
            className="px-2.5 py-1.5 rounded-lg bg-slate-800 text-slate-300 hover:text-white text-sm">‹</button>
          <span className="w-36 text-center text-sm text-slate-200">{MONTH_FMT.format(new Date(cursor.year, cursor.month, 1))}</span>
          <button onClick={() => shift(1)} aria-label="Next month"
            className="px-2.5 py-1.5 rounded-lg bg-slate-800 text-slate-300 hover:text-white text-sm">›</button>
          <button onClick={() => setCursor({ year: now.getFullYear(), month: now.getMonth() })}
            className="ml-2 px-3 py-1.5 rounded-lg bg-slate-800 text-xs text-slate-300 hover:text-white">Today</button>
        </div>
      </div>

      {error && <p className="mb-3 text-sm text-red-400">{error} — has migration 002 been run?</p>}

      {loading ? (
        <p className="text-sm text-slate-500">Loading…</p>
      ) : error ? null : data.tasks.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-800 p-10 text-center text-sm text-slate-500">
          No open tasks. Every task that is not Done appears here.
        </div>
      ) : (
        <div className="overflow-auto rounded-xl border border-slate-800 max-h-[calc(100vh-10rem)]">
          <table className="border-separate border-spacing-0 text-sm">
            <thead>
              <tr>
                <th className="sticky left-0 top-0 z-30 bg-slate-900 border-b border-r border-slate-800 px-3 py-2 text-left text-xs font-semibold text-slate-300 min-w-[180px] max-w-[260px]">
                  To-Do List
                </th>
                {days.map((d) => (
                  <th key={d.key}
                    className={`sticky top-0 z-20 border-b border-slate-800 px-2 py-2 text-xs font-medium whitespace-nowrap ${
                      d.key === today ? 'bg-indigo-950 text-indigo-300' : d.weekend ? 'bg-slate-900 text-slate-600' : 'bg-slate-900 text-slate-400'
                    }`}>
                    {d.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {groups.map((group) => {
                const open = !collapsed.has(group.id);
                return (
                  <Fragment key={group.id}>
                    <tr>
                      <th scope="rowgroup"
                        className="sticky left-0 z-10 bg-slate-900 border-b border-r border-slate-800 px-3 py-2 text-left min-w-[180px] max-w-[260px]">
                        <button onClick={() => toggleGroup(group.id)} aria-expanded={open}
                          className="flex w-full items-center gap-2 text-xs font-semibold text-slate-200 hover:text-white">
                          <span className="w-3 text-slate-400" aria-hidden="true">{open ? '▾' : '▸'}</span>
                          <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: group.color }} />
                          <span className="truncate">{group.name}</span>
                          <span className="ml-auto text-slate-500 tabular-nums">{group.tasks.length}</span>
                        </button>
                      </th>
                      <td colSpan={days.length} className="bg-slate-900 border-b border-slate-800" />
                    </tr>
                    {open && group.tasks.map((task) => (
                    <tr key={task.id} className="group">
                      <th scope="row"
                        className="sticky left-0 z-10 bg-slate-950 group-hover:bg-slate-900 border-b border-r border-slate-800 pl-9 pr-3 py-2 text-left font-normal text-slate-200 min-w-[180px] max-w-[260px]">
                        <div className="flex items-center gap-2">
                          <Link to={`?task=${task.id}`} title={task.title}
                            className="truncate text-blue-400 hover:text-blue-300 hover:underline">
                            {task.title}
                          </Link>
                        </div>
                      </th>
                      {days.map((d) => {
                        const log = logMap.get(`${task.id}|${d.key}`);
                        return (
                          <td key={d.key}
                            className={`border-b border-slate-800/60 p-0 text-center ${
                              d.key === today ? 'bg-indigo-950/30' : d.weekend ? 'bg-slate-900/40' : ''
                            }`}>
                            <button
                              onClick={() => { setTip(null); setEditing({ task, day: d }); }}
                              onMouseEnter={(e) => log && showTip(e, task, d, log)}
                              onMouseLeave={() => setTip(null)}
                              onFocus={(e) => log && showTip(e, task, d, log)}
                              onBlur={() => setTip(null)}
                              aria-label={`${task.title}, ${d.label}${log ? ': ' + (log.note || 'work done') : ': no entry'}`}
                              className="w-full min-w-[56px] h-9 text-slate-100 font-medium hover:bg-slate-800 focus:outline-none focus:bg-slate-800">
                              {log ? 'X' : ''}
                            </button>
                          </td>
                        );
                      })}
                    </tr>
                    ))}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {tip && (
        <div className="fixed z-[60] pointer-events-none -translate-x-1/2 max-w-[280px] rounded-lg bg-slate-800 border border-slate-600 px-3 py-2 shadow-xl"
          style={{ left: tip.x, top: tip.y }}>
          <p className="text-[10px] uppercase tracking-wider text-slate-400">{tip.date} · {tip.title}</p>
          <p className="mt-1 text-xs text-slate-100 whitespace-pre-wrap break-words">
            {tip.note || <span className="text-slate-500">No note added</span>}
          </p>
        </div>
      )}

      {openTaskId && (
        <TaskDetailPanel
          key={openTaskId}
          taskId={openTaskId}
          companies={companies}
          people={people}
          onClose={closeTask}
          onUpdate={load}
        />
      )}

      {editing && (
        <NoteModal
          task={editing.task}
          day={editing.day}
          existing={logMap.get(`${editing.task.id}|${editing.day.key}`)}
          onSave={saveNote(editing.task, editing.day)}
          onRemove={removeNote(editing.task, editing.day)}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  );
}
