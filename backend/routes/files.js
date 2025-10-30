const express = require('express');
const router = express.Router();

// Save file metadata
router.post('/', async (req, res) => {
  const {
    milestone_id,
    file_name,
    file_size,
    file_type,
    ipfs_hash,
    encryption_key,
    uploaded_by
  } = req.body;
  
  const pool = req.app.get('db');

  try {
    const result = await pool.query(
      `INSERT INTO files 
       (milestone_id, file_name, file_size, file_type, ipfs_hash, encryption_key, uploaded_by) 
       VALUES ($1, $2, $3, $4, $5, $6, $7) 
       RETURNING *`,
      [milestone_id, file_name, file_size, file_type, ipfs_hash, encryption_key, uploaded_by.toLowerCase()]
    );

    res.json({ success: true, file: result.rows[0] });
  } catch (error) {
    console.error('Save file error:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// Get files by milestone
router.get('/milestone/:milestone_id', async (req, res) => {
  const { milestone_id } = req.params;
  const pool = req.app.get('db');

  try {
    const result = await pool.query(
      'SELECT * FROM files WHERE milestone_id = $1 ORDER BY uploaded_at DESC',
      [milestone_id]
    );

    res.json({ success: true, files: result.rows });
  } catch (error) {
    console.error('Get files error:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// Get file by IPFS hash
router.get('/ipfs/:ipfs_hash', async (req, res) => {
  const { ipfs_hash } = req.params;
  const pool = req.app.get('db');

  try {
    const result = await pool.query(
      'SELECT * FROM files WHERE ipfs_hash = $1',
      [ipfs_hash]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ success: false, error: 'File not found' });
    }

    res.json({ success: true, file: result.rows[0] });
  } catch (error) {
    console.error('Get file error:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

module.exports = router;
