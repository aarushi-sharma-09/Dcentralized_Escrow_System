-- Users table
CREATE TABLE users (
    id SERIAL PRIMARY KEY,
    wallet_address VARCHAR(42) UNIQUE NOT NULL,
    username VARCHAR(100),
    email VARCHAR(255),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Projects table
CREATE TABLE projects (
    id SERIAL PRIMARY KEY,
    blockchain_id INTEGER UNIQUE NOT NULL,
    client_address VARCHAR(42) NOT NULL,
    freelancer_address VARCHAR(42) NOT NULL,
    description TEXT NOT NULL,
    total_amount DECIMAL(20, 8) NOT NULL,
    status VARCHAR(20) DEFAULT 'Active',
    current_milestone INTEGER DEFAULT 0,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (client_address) REFERENCES users(wallet_address),
    FOREIGN KEY (freelancer_address) REFERENCES users(wallet_address)
);

-- Milestones table
CREATE TABLE milestones (
    id SERIAL PRIMARY KEY,
    project_id INTEGER NOT NULL,
    milestone_index INTEGER NOT NULL,
    description TEXT NOT NULL,
    amount DECIMAL(20, 8) NOT NULL,
    file_format VARCHAR(10) NOT NULL,
    file_hash VARCHAR(66),
    encrypted_hash VARCHAR(100),
    ipfs_hash VARCHAR(100),
    status VARCHAR(20) DEFAULT 'Pending',
    submitted_at TIMESTAMP,
    approved_at TIMESTAMP,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
    UNIQUE(project_id, milestone_index)
);

-- Transactions table
CREATE TABLE transactions (
    id SERIAL PRIMARY KEY,
    project_id INTEGER,
    milestone_id INTEGER,
    tx_hash VARCHAR(66) UNIQUE NOT NULL,
    event_type VARCHAR(50) NOT NULL,
    from_address VARCHAR(42),
    to_address VARCHAR(42),
    amount DECIMAL(20, 8),
    block_number INTEGER,
    timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (project_id) REFERENCES projects(id),
    FOREIGN KEY (milestone_id) REFERENCES milestones(id)
);

-- Files table
CREATE TABLE files (
    id SERIAL PRIMARY KEY,
    milestone_id INTEGER NOT NULL,
    file_name VARCHAR(255) NOT NULL,
    file_size BIGINT,
    file_type VARCHAR(50),
    ipfs_hash VARCHAR(100) UNIQUE NOT NULL,
    encryption_key TEXT,
    uploaded_by VARCHAR(42) NOT NULL,
    uploaded_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (milestone_id) REFERENCES milestones(id) ON DELETE CASCADE
);

-- Disputes table
CREATE TABLE disputes (
    id SERIAL PRIMARY KEY,
    project_id INTEGER NOT NULL,
    milestone_id INTEGER NOT NULL,
    raised_by VARCHAR(42) NOT NULL,
    reason TEXT NOT NULL,
    status VARCHAR(20) DEFAULT 'Open',
    resolution TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    resolved_at TIMESTAMP,
    FOREIGN KEY (project_id) REFERENCES projects(id),
    FOREIGN KEY (milestone_id) REFERENCES milestones(id)
);

-- Notifications table
CREATE TABLE notifications (
    id SERIAL PRIMARY KEY,
    user_address VARCHAR(42) NOT NULL,
    project_id INTEGER,
    type VARCHAR(50) NOT NULL,
    message TEXT NOT NULL,
    is_read BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_address) REFERENCES users(wallet_address),
    FOREIGN KEY (project_id) REFERENCES projects(id)
);

-- Create indexes
CREATE INDEX idx_projects_client ON projects(client_address);
CREATE INDEX idx_projects_freelancer ON projects(freelancer_address);
CREATE INDEX idx_milestones_project ON milestones(project_id);
CREATE INDEX idx_transactions_project ON transactions(project_id);
CREATE INDEX idx_notifications_user ON notifications(user_address);
CREATE INDEX idx_notifications_unread ON notifications(user_address, is_read);
