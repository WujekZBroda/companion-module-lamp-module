# Development notes

For developers and reviewers. User documentation is in [companion/HELP.md](companion/HELP.md).

## Architecture

- Fork of [bitfocus/companion-module-generic-artnet](https://github.com/bitfocus/companion-module-generic-artnet) v3.0.0. Upstream files in `src/` are changed as little as possible (a few hook lines); lamp features live in `src/lamps/`. Upstream releases are merged with `git merge upstream/master`.
- Stack as upstream: TypeScript, ESM, `@companion-module/base` ~2.1 (Companion 5.0+), Node 26, Yarn 4.
- Commands: `yarn build`, `yarn lint`, `yarn test` (vitest, tests in `__tests__` folders), `yarn package`.

| Path                     | Role                                                                                                                |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------- |
| `src/lamps/model.ts`     | `parseLamps`, `getLampChannels`, `validateLampAddresses`: typed view of the flat lamp config keys                   |
| `src/lamps/config.ts`    | Lamp config fields, built from the current config: only configured lamps and channels, no visibility expressions    |
| `src/lamps/actions.ts`   | Lamp actions; definitions are rebuilt on every config update, because lamp and channel choices come from the config |
| `src/lamps/defaults.ts`  | `applyLampDefaults`: writes channel defaults into the DMX buffer                                                    |
| `src/lamps/frame.ts`     | Frame length for the "Channels to send" option                                                                      |
| `src/lamps/presets.ts`   | Preset store (`parseLampPresets`, `snapshotLamp`, `getSnapshotChanges`)                                             |
| `src/lamps/feedbacks.ts` | Lamp feedbacks (rebuilt on every config update, like the actions)                                                   |
| `src/lamps/variables.ts` | Lamp variable definitions and values; `VariableCache` sends only changed values                                     |
| `src/lamps/units.ts`     | Channel range field (`parseRange`), linear `unitToDmx`/`dmxToUnit`, `LampUnitState`                                 |
| `src/lamps/upgrades.ts`  | Lamp upgrade scripts                                                                                                |
| `src/lamps/constants.ts` | Lamp limits                                                                                                         |

## Manual test in Companion

Build with `yarn package` and import `lamp-module-<version>.tgz` in Companion 5.0+ (Modules → Import module package), or point the Companion developer modules folder at the repository after `yarn build`. A GitHub release attaches the package automatically (`.github/workflows/release.yaml`). Check: first frame holds the lamp defaults (no blink at start), unit actions and offsets, presets survive a restart, variables follow fades, and a 0.0.x config export upgrades without errors in the log.

## Rules

- Config keys (`lamp_number`, `preset_slots`, `lamp_N_name`, `lamp_N_channel_count`, `lamp_N_channel_C_{name,dmx,default,range}`, `lamp_N_presets`) are stored in existing connections: do not rename them.
- `UpgradeScripts` in `src/upgrades.ts` is append-only. Index 0 is the upgrade script of lamp-module 0.0.x, which existing connections have already run; upstream scripts follow. Any change to action, feedback or config ids or options needs a new script at the end.
- The manifest `legacyIds` does not contain upstream's `artnet`, so Generic Art-Net connections are never migrated into this module.

## Changes compared to generic-artnet v3.0.0

### 0.2.2

- Fix: after All off (or Off, a preset, a DMX action) brought a channel back to the value it had before a unit action, `LampUnitState` still treated the unit value as current, so `_value`, `_display`, `lamp_channel_value` and unit offsets used the old value. `main.ts` now wraps `transitions.run` so every value sent to a channel calls `lampUnits.onRun()`, which drops a stored unit value unless it is the target of that same unit action. Repeated unit offsets before the first tick stay exact. Apply defaults clears the unit values and updates variables and feedbacks.

### 0.2.1

- Config form: `getConfigFields()` builds lamp fields from `this.config`, only for the configured lamps and channels, with no `isVisibleExpression` (for example 10 lamps x 3 channels: 159 fields instead of 1160). Companion 5.0 requests the fields again after a config save (`watchEdit` subscription), so new lamps and channels appear after saving. The form keeps config keys that have no field, so presets and settings of removed lamps and channels are kept. The hidden `lamp_N_presets` field is no longer needed.

### 0.2.0

- Config form: 4 fields per channel instead of 7 (about 1160 fields instead of 1928), visibility expressions with at most two conditions. The form was slow in Companion because every change re-evaluates all visibility expressions.
- Channel units: the `unit` dropdown with fixed ranges and the custom `_min`, `_max`, `_suffix` fields are replaced by one text field `lamp_N_channel_C_range` (`2700-6500 K`, `0-100%`, `-10..10 °`; empty = DMX). Invalid ranges fall back to DMX and are logged on config update. 0.1.x unit keys are not migrated (0.1.x was only used on test instances); 0.0.x configs had no units.

### 0.1.1

- Manifest `products` changed to "Art-Net Lamp module", so the module is listed as "Generic: Art-Net Lamp module". Id unchanged, no upgrade script.

### 0.1.0

- Module identity: id and name `lamp-module`, own maintainer and repository, version 0.1.0.
- Upgrade script of lamp-module 0.0.x ported to API 2.x at index 0.
- `send_channels` config option: full universe (default) or up to the highest lamp channel. Missing value means full universe, so no upgrade script.
- Lamp model and config fields. Field ids and stored keys are the same as in 0.0.x; `isVisible` functions became `isVisibleExpression`. Default DMX address of a channel field changed from 1 to `lamp * 8 + channel + 1`; this only affects values that were never saved. Invalid and duplicated addresses are logged as warnings on every config update.
- Start-up: lamp defaults are written into the buffer in `init()` before the Art-Net client exists, and the first frame is sent right after `configUpdated()`. 0.0.x sent an all-zero frame first. `configUpdated()` does not touch the buffer, so saving the config keeps the current values.
- Lamp actions on API 2.x number fields (expressions instead of `parseVariablesInString`, `isVisibleExpression` instead of `isVisible` functions). Value fields are not `asInteger`, because user expressions often return fractions; values are rounded when the frame is built. The channel option of lamp `N` keeps its 0.0.x id `lamp_N_channel` with values `lamp_N_channel_C`. Renamed action ids (0.0.x → 0.1.0): `set_value_by_lamp_channel` → `lamp_set`, `offset_value_by_channel_name` → `lamp_offset`, `all_off` → `lamp_all_off`, `apply_lamp_defaults` → `lamp_defaults_apply`; `lamp_off` is unchanged.
- Upgrade script `upgradeLampModule010` (appended after the upstream scripts) migrates 0.0.x actions and feedbacks: renamed ids (also `save_lamp_preset` → `lamp_preset_save`, `recall_lamp_preset` → `lamp_preset_recall`, `ChannelState` → `channel_state`, `ChannelStateByName` → `lamp_channel_state` with `dmx_channel`/`dmx_value` → `channel`/`value`) and textinput values to number field values. A variable with a sign (`-$(local:x)`) becomes a numeric expression; `FixupNumericOrVariablesValueToExpressions` alone would wrap it in `parseVariables()`, which returns text. Empty values become 0, as in 0.0.x. Test fixture: `src/lamps/__tests__/fixtures/lamp-module-0.0.x-actions.json` (one action per option pattern found in real 0.0.x configs, no user data).
- Channel units: config keys `lamp_N_channel_C_unit` (default `dmx`) and, for `custom`, `_min`, `_max`, `_suffix`. `lamp_set` and `lamp_offset` get an option `unit` (`dmx` default, or `channel`); the value fields are widened to ±1000000 and clamped to the unit range in the callback. Missing keys and options mean DMX, so no upgrade script. `LampUnitState` (one per instance, `self.lampUnits`) keeps the last value set in a unit per DMX channel; it is used as long as the buffer still holds the converted value (or the fade has not started), otherwise the value is read back from the buffer. This keeps repeated unit offsets exact without hooks into upstream actions.
- Lamp presets: actions `lamp_preset_save`, `lamp_preset_recall` (ids as mapped by `upgradeLampModule010`) and new `lamp_preset_save_all`, `lamp_preset_recall_all`; option `preset` is a dropdown of slot numbers. The store format is unchanged from 0.0.x: `lamp_N_presets` holds JSON `{slot: {channelIndex: dmx}}`, keyed by channel index so re-addressing keeps presets. Values are read and written as DMX (unit-independent). Saving updates `self.config` and calls `saveConfig()` once, also for all lamps. Recall uses upstream transitions.
- Feedbacks `channel_state` and `lamp_channel_state` (the ids `upgradeLampModule010` maps 0.0.x feedbacks to) and new value feedback `lamp_channel_value`. Values are compared as sent (rounded DMX); the `unit` option is missing in upgraded feedbacks, which means DMX. Feedback definitions are now also set in `configUpdated()`.
- Variables: `lamp_N_channel_C` and `dmx_A` as in 0.0.x, new `_value` and `_display` in the channel unit (read through `LampUnitState`, so they match what unit actions set). Updated after every transition tick and on config update; only changed values are sent. Ids only use lamp and channel indexes and DMX addresses, so they need no sanitising. Hooks in `main.ts`: the transition callback (checks lamp feedbacks, updates variables) and `configUpdated()`.
- vitest with tests, CI test job.
