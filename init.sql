CREATE TABLE ministries (
    id SERIAL PRIMARY KEY,
    code VARCHAR(20) UNIQUE NOT NULL,
    name VARCHAR(255) NOT NULL
);

CREATE TABLE kpis (
    id SERIAL PRIMARY KEY,
    pentagon SMALLINT NOT NULL CHECK (pentagon BETWEEN 1 AND 5),
    title VARCHAR(255) NOT NULL
);

CREATE TABLE kpi_reports (
    id SERIAL PRIMARY KEY,
    ministry_id INTEGER NOT NULL REFERENCES ministries(id) ON DELETE CASCADE,
    kpi_id INTEGER NOT NULL REFERENCES kpis(id) ON DELETE CASCADE,
    period VARCHAR(10) NOT NULL,
    target NUMERIC(10,2) NOT NULL,
    actual NUMERIC(10,2) NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'DRAFT',
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE audit_logs (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL,
    action VARCHAR(50) NOT NULL,
    entity VARCHAR(50) NOT NULL,
    entity_id INTEGER NOT NULL,
    old_value JSONB,
    new_value JSONB,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Seed 30 ministries & 50 KPIs
INSERT INTO ministries (code, name)
SELECT 'MIN-' || i, 'Ministry ' || i FROM generate_series(1, 30) AS i;

INSERT INTO kpis (pentagon, title)
SELECT ((i - 1) % 5) + 1, 'Pentagonal KPI #' || i FROM generate_series(1, 50) AS i;

-- Bulk-seed 200,000 rows in ~2 seconds
INSERT INTO kpi_reports (ministry_id, kpi_id, period, target, actual, status)
SELECT
    (floor(random() * 30) + 1)::int,
    (floor(random() * 50) + 1)::int,
    '2026-Q' || (floor(random() * 4) + 1)::int,
    100.00,
    round((random() * 100)::numeric, 2),
    (ARRAY['DRAFT', 'SUBMITTED', 'APPROVED'])[floor(random() * 3) + 1]
FROM generate_series(1, 200000);