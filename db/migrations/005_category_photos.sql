-- Categories that still use their starter drawing move to a photo. Pictures changed since then are left alone.
UPDATE categories SET image = '/parts/cat-' || slug || '.webp'
WHERE image = '/parts/cat-' || slug || '.svg'
  AND slug IN ('development-boards', 'sensors-modules', 'communication-modules', 'ics-semiconductors', 'processors-gpus', 'robotics-automation', 'power-electronics', 'test-measurement');
