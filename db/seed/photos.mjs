/** Photos for starter products, by product slug. Files are public/parts/photo-<slug>.webp. Products not listed keep only their drawing. */
const unsplash = ["Unsplash License", "https://unsplash.com/license"];
const bySa = (version) => [`CC BY-SA ${version}`, `https://creativecommons.org/licenses/by-sa/${version}/`];
const onBoard = "Shows the chip fitted on a board. The part is sold on its own.";
const commons = (file) => `https://commons.wikimedia.org/wiki/File:${file}`;

/** slug: [alt, note, credit, credit URL, licence, licence URL] */
export const photos = {
  "arduino-uno-r3": ["Arduino UNO R3 board seen from above", null, "Vishnu Mohanan", "https://unsplash.com/photos/kyDsOF8gsIA", ...unsplash],
  "raspberry-pi-4-model-b": ["Raspberry Pi 4 Model B board with its USB and network ports", null, "Jainath Ponnala", "https://unsplash.com/photos/jvHymbpto1E", ...unsplash],
  "bosch-bme280": ["Close-up of a BME280 sensor on a circuit board", onBoard, "Laserlicht", commons("BME280.jpg"), ...bySa("4.0")],
  "stm32f103c8t6": ["STM32F103C8T6 microcontroller on a circuit board", onBoard, "ZyMOS", commons("ST-STM32F103C8T6.webp"), ...bySa("4.0")],
  "ti-ads1115": ["ADS1115 converter chip on a circuit board", onBoard, "Pradeep717", commons("16bit_ADC_Card.jpg"), ...bySa("4.0")],
  "ti-drv8825": ["DRV8825 motor driver chip on a purple carrier board", onBoard, "Ogoorcs", commons("DRV8825_stepper_motor_controller_carrier.jpg"), ...bySa("4.0")],
  "ti-ina219": ["INA219 current sensor chip on a circuit board", onBoard, "oomlout", commons("Adafruit_INA219_high_side_DC_current_sensor_module.jpg"), ...bySa("2.0")],
};
