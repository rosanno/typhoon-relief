-- Demo data: Donsol / Bicol area (coordinates approximate). Safe to re-run.
INSERT INTO centers (name, barangay, address, contact, lat, lng, capacity, status)
SELECT * FROM (VALUES
  ('Donsol Central School Gym',  'Poblacion',  'Poblacion, Donsol, Sorsogon',   '0917-000-0001', 12.9080, 123.6040, 300, 'open'),
  ('Barangay Banban Covered Court','Banban',   'Banban, Donsol, Sorsogon',      '0917-000-0002', 12.8890, 123.6150, 150, 'open'),
  ('Alin Elementary School',     'Alin',       'Alin, Donsol, Sorsogon',        '0917-000-0003', 12.9250, 123.5900, 200, 'open'),
  ('Old Municipal Hall Annex',   'Poblacion',  'Poblacion, Donsol, Sorsogon',   '0917-000-0004', 12.9065, 123.6065, 80,  'closed')
) AS v(name, barangay, address, contact, lat, lng, capacity, status)
WHERE NOT EXISTS (SELECT 1 FROM centers);

WITH h AS (
  INSERT INTO households (head_name, barangay, address, contact)
  SELECT * FROM (VALUES
    ('Maria Santos', 'Poblacion', 'Purok 2', '0918-111-1111'),
    ('Jose Dela Cruz', 'Banban', 'Purok 5', '0918-222-2222'),
    ('Ana Reyes', 'Alin', 'Purok 1', '0918-333-3333')
  ) AS v(head_name, barangay, address, contact)
  WHERE NOT EXISTS (SELECT 1 FROM households)
  RETURNING id, head_name
)
INSERT INTO residents (household_id, full_name, birthdate, sex, is_pwd, is_pregnant, notes)
SELECT h.id, r.full_name, r.birthdate::date, r.sex, r.is_pwd, r.is_pregnant, r.notes
FROM h JOIN (VALUES
  ('Maria Santos',   'Maria Santos',    '1958-03-14', 'F', false, false, 'Maintenance meds: hypertension'),
  ('Maria Santos',   'Pedro Santos',    '1985-07-02', 'M', false, false, NULL),
  ('Maria Santos',   'Baby Luz Santos', date_trunc('month', now())::date - 200, 'F', false, false, NULL),
  ('Jose Dela Cruz', 'Jose Dela Cruz',  '1979-11-30', 'M', true,  false, 'Uses wheelchair'),
  ('Jose Dela Cruz', 'Lita Dela Cruz',  '1983-05-21', 'F', false, true,  '8 months pregnant'),
  ('Ana Reyes',      'Ana Reyes',       '1990-01-09', 'F', false, false, NULL),
  ('Ana Reyes',      'Lolo Ben Reyes',  '1949-09-09', 'M', false, false, NULL)
) AS r(head_name, full_name, birthdate, sex, is_pwd, is_pregnant, notes) ON r.head_name = h.head_name;
