const express = require('express');
const router = express.Router();

// Create new project
router.post('/', async (req, res) => {
  const {
    blockchain_id,
    client_address,
    freelancer_address,
    description,
    total_amount,
    milestones
  } = req.body;
  
  const pool = req.app.get('db');
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    // Insert project
    const projectResult = await client.query(
      `INSERT INTO projects 
       (blockchain_id, client_address, freelancer_address, description, total_amount) 
       VALUES ($1, $2, $3, $4, $5) 
       RETURNING *`,
      [blockchain_id, client_address.toLowerCase(), freelancer_address.toLowerCase(), description, total_amount]
    );

    const project = projectResult.rows[0];

    // Insert milestones
    const milestonePromises = milestones.map((m, index) => {
      return client.query(
        `INSERT INTO milestones 
         (project_id, milestone_index, description, amount, file_format) 
         VALUES ($1, $2, $3, $4, $5) 
         RETURNING *`,
        [project.id, index, m.description, m.amount, m.file_format]
      );
    });

    const milestoneResults = await Promise.all(milestonePromises);
    const insertedMilestones = milestoneResults.map(r => r.rows[0]);

    await client.query('COMMIT');

    res.json({
      success: true,
      project: {
        ...project,
        milestones: insertedMilestones
      }
    });
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('Create project error:', error);
    res.status(500).json({ success: false, error: error.message });
  } finally {
    client.release();
  }
});

// Get projects by user (client or freelancer)
router.get('/user/:wallet_address', async (req, res) => {
  const { wallet_address } = req.params;
  const pool = req.app.get('db');

  try {
    const result = await pool.query(
      `SELECT p.*, 
              json_agg(
                json_build_object(
                  'id', m.id,
                  'milestone_index', m.milestone_index,
                  'description', m.description,
                  'amount', m.amount,
                  'file_format', m.file_format,
                  'file_hash', m.file_hash,
                  'ipfs_hash', m.ipfs_hash,
                  'status', m.status,
                  'submitted_at', m.submitted_at,
                  'approved_at', m.approved_at
                ) ORDER BY m.milestone_index
              ) as milestones
       FROM projects p
       LEFT JOIN milestones m ON p.id = m.project_id
       WHERE p.client_address = $1 OR p.freelancer_address = $1
       GROUP BY p.id
       ORDER BY p.created_at DESC`,
      [wallet_address.toLowerCase()]
    );

    res.json({ success: true, projects: result.rows });
  } catch (error) {
    console.error('Get projects error:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// Get single project by ID
router.get('/:id', async (req, res) => {
  const { id } = req.params;
  const pool = req.app.get('db');

  try {
    const result = await pool.query(
      `SELECT p.*, 
              json_agg(
                json_build_object(
                  'id', m.id,
                  'milestone_index', m.milestone_index,
                  'description', m.description,
                  'amount', m.amount,
                  'file_format', m.file_format,
                  'file_hash', m.file_hash,
                  'ipfs_hash', m.ipfs_hash,
                  'status', m.status,
                  'submitted_at', m.submitted_at,
                  'approved_at', m.approved_at
                ) ORDER BY m.milestone_index
              ) as milestones
       FROM projects p
       LEFT JOIN milestones m ON p.id = m.project_id
       WHERE p.id = $1
       GROUP BY p.id`,
      [id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ success: false, error: 'Project not found' });
    }

    res.json({ success: true, project: result.rows[0] });
  } catch (error) {
    console.error('Get project error:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// Update project status
router.put('/:id/status', async (req, res) => {
  const { id } = req.params;
  const { status, current_milestone } = req.body;
  const pool = req.app.get('db');

  try {
    const result = await pool.query(
      `UPDATE projects 
       SET status = $1, current_milestone = $2, updated_at = CURRENT_TIMESTAMP 
       WHERE id = $3 
       RETURNING *`,
      [status, current_milestone, id]
    );

    res.json({ success: true, project: result.rows[0] });
  } catch (error) {
    console.error('Update project error:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

module.exports = router;
