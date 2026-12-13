import * as migration_20260918_151419_initial from './20260918_151419_initial';
import * as migration_20261211_064042_sandbox_agency_and_sites from './20261211_064042_sandbox_agency_and_sites';
import * as migration_20261211_064805_sandbox_phone_field from './20261211_064805_sandbox_phone_field';
import * as migration_20261211_141515_sandbox_homepage from './20261211_141515_sandbox_homepage';
import * as migration_20261212_150000_skip_label_text from './20261212_150000_skip_label_text';
import * as migration_20261213_144210_header_logo from './20261213_144210_header_logo';

export const migrations = [
  {
    up: migration_20260918_151419_initial.up,
    down: migration_20260918_151419_initial.down,
    name: '20260918_151419_initial',
  },
  {
    up: migration_20261211_064042_sandbox_agency_and_sites.up,
    down: migration_20261211_064042_sandbox_agency_and_sites.down,
    name: '20261211_064042_sandbox_agency_and_sites',
  },
  {
    up: migration_20261211_064805_sandbox_phone_field.up,
    down: migration_20261211_064805_sandbox_phone_field.down,
    name: '20261211_064805_sandbox_phone_field',
  },
  {
    up: migration_20261211_141515_sandbox_homepage.up,
    down: migration_20261211_141515_sandbox_homepage.down,
    name: '20261211_141515_sandbox_homepage',
  },
  {
    up: migration_20261212_150000_skip_label_text.up,
    down: migration_20261212_150000_skip_label_text.down,
    name: '20261212_150000_skip_label_text',
  },
  {
    up: migration_20261213_144210_header_logo.up,
    down: migration_20261213_144210_header_logo.down,
    name: '20261213_144210_header_logo'
  },
];
