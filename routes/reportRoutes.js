const router = require('express').Router();
const c = require('../controllers/reportController');
const { asyncH } = require('../utils/helpers');
const { requirePermission } = require('../middleware/roleMiddleware');
router.use(requirePermission('reports'));
router.get('/:type', asyncH(c.json));
router.get('/:type/csv', asyncH(c.csv));
router.get('/:type/pdf', asyncH(c.pdf));
module.exports = router;
