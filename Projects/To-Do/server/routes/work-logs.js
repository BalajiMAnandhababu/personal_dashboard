import { Router } from 'express';
import { supabase } from '../lib/supabase.js';

const router = Router();

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

// GET /api/work-logs/matrix?from=YYYY-MM-DD&to=YYYY-MM-DD
// Returns all unfinished tasks (any status except done) plus the work logs that fall in the range.
router.get('/matrix', async (req, res) => {
  const { from, to } = req.query;
  if (!DATE_RE.test(from ?? '') || !DATE_RE.test(to ?? '')) {
    return res.status(400).json({ error: 'from and to (YYYY-MM-DD) are required' });
  }

  const { data: tasks, error: tErr } = await supabase
    .from('tasks')
    .select('id, title, status, company:companies(id, name, color), assignee:people(id, name, initials, avatar_color)')
    .neq('status', 'done')
    .is('parent_task_id', null)
    .order('created_at', { ascending: true });
  if (tErr) return res.status(500).json({ error: tErr.message });

  const ids = (tasks ?? []).map((t) => t.id);
  let logs = [];
  if (ids.length) {
    const { data, error } = await supabase
      .from('task_work_logs')
      .select('id, task_id, work_date, note')
      .in('task_id', ids)
      .gte('work_date', from)
      .lte('work_date', to);
    if (error) return res.status(500).json({ error: error.message });
    logs = data ?? [];
  }

  res.json({ tasks: tasks ?? [], logs });
});

// PUT /api/work-logs  { task_id, work_date, note } — create or update the day's entry
router.put('/', async (req, res) => {
  const { task_id, work_date, note } = req.body;
  if (!task_id || !DATE_RE.test(work_date ?? '')) {
    return res.status(400).json({ error: 'task_id and work_date (YYYY-MM-DD) are required' });
  }
  const { data, error } = await supabase
    .from('task_work_logs')
    .upsert({ task_id, work_date, note: (note ?? '').trim() }, { onConflict: 'task_id,work_date' })
    .select('id, task_id, work_date, note')
    .single();
  if (error) return res.status(400).json({ error: error.message });
  res.json(data);
});

// DELETE /api/work-logs?task_id=&work_date= — remove the X
router.delete('/', async (req, res) => {
  const { task_id, work_date } = req.query;
  if (!task_id || !DATE_RE.test(work_date ?? '')) {
    return res.status(400).json({ error: 'task_id and work_date (YYYY-MM-DD) are required' });
  }
  const { error } = await supabase
    .from('task_work_logs').delete().eq('task_id', task_id).eq('work_date', work_date);
  if (error) return res.status(400).json({ error: error.message });
  res.status(204).end();
});

export default router;
