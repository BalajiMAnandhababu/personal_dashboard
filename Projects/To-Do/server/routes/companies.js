import { Router } from 'express';
import { supabase } from '../lib/supabase.js';

const router = Router();

router.get('/', async (req, res) => {
  const { data, error } = await supabase.from('companies').select('*').order('name');
  if (error) return res.status(500).json({ error: error.message });
  res.json(data ?? []);
});

router.post('/', async (req, res) => {
  const name  = String(req.body?.name ?? '').trim();
  const color = String(req.body?.color ?? '');
  if (!name || name.length > 60) return res.status(400).json({ error: 'name is required (max 60 characters)' });
  if (!/^#[0-9a-fA-F]{6}$/.test(color)) return res.status(400).json({ error: 'color must be a hex code like #185FA5' });

  const { data: existing, error: eErr } = await supabase.from('companies').select('name');
  if (eErr) return res.status(500).json({ error: eErr.message });
  if (existing.some((c) => c.name.toLowerCase() === name.toLowerCase())) {
    return res.status(409).json({ error: `A company called "${name}" already exists` });
  }

  const { data, error } = await supabase.from('companies').insert({ name, color }).select('*').single();
  if (error) return res.status(400).json({ error: error.message });
  res.status(201).json(data);
});

router.get('/:id', async (req, res) => {
  const { data, error } = await supabase
    .from('companies').select('*, tasks(*)').eq('id', req.params.id).single();
  if (error) return res.status(404).json({ error: error.message });
  res.json(data);
});

export default router;
