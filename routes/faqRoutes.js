const router = require('express').Router();
const { pool } = require('../config/database');
const { makeCrud } = require('../utils/crud');
const { asyncH } = require('../utils/helpers');
const { requirePermission } = require('../middleware/roleMiddleware');
const crud = makeCrud({
  table: 'faqs', pk: 'faq_id', module: 'FAQs', label: 'FAQ', searchCols: ['question', 'answer'], filters: ['status'], orderBy: 'display_order, faq_id',
  fields: [
    { name: 'question', type: 'str', required: true, max: 255 }, { name: 'answer', type: 'text', required: true },
    { name: 'display_order', label: 'Display order', type: 'int', min: 0, max: 100000, default: 0 },
    { name: 'status', type: 'enum', values: ['Enabled', 'Disabled'], default: 'Enabled' }
  ]
});
const perm = requirePermission('faqs');
router.get('/', asyncH(async (req, res) => { const [rows] = await pool.query("SELECT faq_id,question,answer FROM faqs WHERE status='Enabled' ORDER BY display_order, faq_id"); res.json({ success: true, data: rows }); }));
router.get('/manage', perm, asyncH(crud.list));
router.post('/', perm, asyncH(crud.create));
router.get('/:id', perm, asyncH(crud.get));
router.put('/:id', perm, asyncH(crud.update));
router.delete('/:id', perm, asyncH(crud.remove));
module.exports = router;
