const express = require('express');
const router = express.Router();

// Submit milestone
router.post('/:id/submit', async (req, res) => {
  const { id } = req.params;
  const { file_hash, encrypted_hash, ipfs_hash } = req.body;
  const pool = req.app.get('db');

  try {
    const result = await pool.query(
      `UPDATE milestones 
       SET file_hash = $1, 
           encrypted_hash = $2, 
           ipfs_hash = $3, 
           status = 'Submitted', 
           submitted_at = CURRENT_TIMESTAMP 
       WHERE id = $4 
       RETURNING *`,
      [file_hash, encrypted_hash, ipfs_hash, id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ success: false, error: 'Milestone not found' });
    }

    res.json({ success: true, milestone: result.rows[0] });
  } catch (error) {
    console.error('Submit milestone error:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// Approve milestone
router.post('/:id/approve', async (req, res) => {
  const { id } = req.params;
  const pool = req.app.get('db');

  try {
    const result = await pool.query(
      `UPDATE milestones 
       SET status = 'Approved', 
           approved_at = CURRENT_TIMESTAMP 
       WHERE id = $1 
       RETURNING *`,
      [id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ success: false, error: 'Milestone not found' });
    }

    res.json({ success: true, milestone: result.rows[0] });
  } catch (error) {
    console.error('Approve milestone error:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// Get milestone by ID
router.get('/:id', async (req, res) => {
  const { id } = req.params;
  const pool = req.app.get('db');

  try {
    const result = await pool.query(
      'SELECT * FROM milestones WHERE id = $1',
      [id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ success: false, error: 'Milestone not found' });
    }

    res.json({ success: true, milestone: result.rows[0] });
  } catch (error) {
    console.error('Get milestone error:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

module.exports = router;
