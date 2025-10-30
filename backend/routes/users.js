const express = require('express');
const router = express.Router();

// Get or create user by wallet address
router.post('/auth', async (req, res) => {
  const { wallet_address } = req.body;
  const pool = req.app.get('db');

  try {
    // Check if user exists
    let result = await pool.query(
      'SELECT * FROM users WHERE wallet_address = $1',
      [wallet_address.toLowerCase()]
    );

    if (result.rows.length === 0) {
      // Create new user
      result = await pool.query(
        'INSERT INTO users (wallet_address) VALUES ($1) RETURNING *',
        [wallet_address.toLowerCase()]
      );
    }

    res.json({ success: true, user: result.rows[0] });
  } catch (error) {
    console.error('Auth error:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// Update user profile
router.put('/:wallet_address', async (req, res) => {
  const { wallet_address } = req.params;
  const { username, email } = req.body;
  const pool = req.app.get('db');

  try {
    const result = await pool.query(
      'UPDATE users SET username = $1, email = $2 WHERE wallet_address = $3 RETURNING *',
      [username, email, wallet_address.toLowerCase()]
    );

    res.json({ success: true, user: result.rows[0] });
  } catch (error) {
    console.error('Update user error:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// Get user by wallet address
router.get('/:wallet_address', async (req, res) => {
  const { wallet_address } = req.params;
  const pool = req.app.get('db');

  try {
    const result = await pool.query(
      'SELECT * FROM users WHERE wallet_address = $1',
      [wallet_address.toLowerCase()]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ success: false, error: 'User not found' });
    }

    res.json({ success: true, user: result.rows[0] });
  } catch (error) {
    console.error('Get user error:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

module.exports = router;
