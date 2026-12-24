-- Photos can carry a note about what they show, and the credit that licences such as CC BY-SA require.
ALTER TABLE product_images
  ADD COLUMN note text,
  ADD COLUMN credit text,
  ADD COLUMN credit_url text,
  ADD COLUMN licence text,
  ADD COLUMN licence_url text;

-- Starter products that have no photo yet get one. The same list is in db/seed/photos.mjs for new databases.
SELECT set_config('app.role', 'system', true);
INSERT INTO product_images (product_id, url, alt, kind, note, credit, credit_url, licence, licence_url)
SELECT p.id, '/parts/photo-' || v.slug || '.webp', v.alt, 'photo', v.note, v.credit, v.credit_url, v.licence, v.licence_url
FROM (VALUES
  ('arduino-uno-r3', 'Arduino UNO R3 board seen from above', NULL, 'Vishnu Mohanan', 'https://unsplash.com/photos/kyDsOF8gsIA', 'Unsplash License', 'https://unsplash.com/license'),
  ('raspberry-pi-4-model-b', 'Raspberry Pi 4 Model B board with its USB and network ports', NULL, 'Jainath Ponnala', 'https://unsplash.com/photos/jvHymbpto1E', 'Unsplash License', 'https://unsplash.com/license'),
  ('bosch-bme280', 'Close-up of a BME280 sensor on a circuit board', 'Shows the chip fitted on a board. The part is sold on its own.', 'Laserlicht', 'https://commons.wikimedia.org/wiki/File:BME280.jpg', 'CC BY-SA 4.0', 'https://creativecommons.org/licenses/by-sa/4.0/'),
  ('stm32f103c8t6', 'STM32F103C8T6 microcontroller on a circuit board', 'Shows the chip fitted on a board. The part is sold on its own.', 'ZyMOS', 'https://commons.wikimedia.org/wiki/File:ST-STM32F103C8T6.webp', 'CC BY-SA 4.0', 'https://creativecommons.org/licenses/by-sa/4.0/'),
  ('ti-ads1115', 'ADS1115 converter chip on a circuit board', 'Shows the chip fitted on a board. The part is sold on its own.', 'Pradeep717', 'https://commons.wikimedia.org/wiki/File:16bit_ADC_Card.jpg', 'CC BY-SA 4.0', 'https://creativecommons.org/licenses/by-sa/4.0/'),
  ('ti-drv8825', 'DRV8825 motor driver chip on a purple carrier board', 'Shows the chip fitted on a board. The part is sold on its own.', 'Ogoorcs', 'https://commons.wikimedia.org/wiki/File:DRV8825_stepper_motor_controller_carrier.jpg', 'CC BY-SA 4.0', 'https://creativecommons.org/licenses/by-sa/4.0/'),
  ('ti-ina219', 'INA219 current sensor chip on a circuit board', 'Shows the chip fitted on a board. The part is sold on its own.', 'oomlout', 'https://commons.wikimedia.org/wiki/File:Adafruit_INA219_high_side_DC_current_sensor_module.jpg', 'CC BY-SA 2.0', 'https://creativecommons.org/licenses/by-sa/2.0/')
) AS v (slug, alt, note, credit, credit_url, licence, licence_url)
JOIN products p ON p.slug = v.slug
WHERE NOT EXISTS (SELECT 1 FROM product_images i WHERE i.product_id = p.id AND i.kind = 'photo');
