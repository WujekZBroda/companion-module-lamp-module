# Development notes

For developers and reviewers. User documentation is in [companion/HELP.md](companion/HELP.md).

## Architecture

- Fork of [bitfocus/companion-module-generic-artnet](https://github.com/bitfocus/companion-module-generic-artnet) v3.0.0. Upstream files in `src/` are changed as little as possible (a few hook lines); lamp features live in `src/lamps/`. Upstream releases are merged with `git merge upstream/master`.
- Stack as upstream: TypeScript, ESM, `@companion-module/base` ~2.1 (Companion 5.0+), Node 26, Yarn 4.
- Commands: `yarn build`, `yarn lint`, `yarn test` (vitest, tests in `__tests__` folders), `yarn package`.

| Path                     | Role                                                                                              |
| ------------------------ | ------------------------------------------------------------------------------------------------- |
| `src/lamps/model.ts`     | `parseLamps`, `getLampChannels`, `validateLampAddresses`: typed view of the flat lamp config keys |
| `src/lamps/config.ts`    | Lamp config fields (pre-created for 32 lamps x 8 channels, shown with `isVisibleExpression`)      |
| `src/lamps/defaults.ts`  | `applyLampDefaults`: writes channel defaults into the DMX buffer                                  |
| `src/lamps/frame.ts`     | Frame length for the "Channels to send" option                                                    |
| `src/lamps/upgrades.ts`  | Lamp upgrade scripts                                                                              |
| `src/lamps/constants.ts` | Lamp limits                                                                                       |

## Rules

- Config keys (`lamp_number`, `preset_slots`, `lamp_N_name`, `lamp_N_channel_count`, `lamp_N_channel_C_{name,dmx,default}`, `lamp_N_presets`) are stored in existing connections: do not rename them.
- `UpgradeScripts` in `src/upgrades.ts` is append-only. Index 0 is the upgrade script of lamp-module 0.0.x, which existing connections have already run; upstream scripts follow. Any change to action, feedback or config ids or options needs a new script at the end.
- The manifest `legacyIds` does not contain upstream's `artnet`, so Generic Art-Net connections are never migrated into this module.

## Changes compared to generic-artnet v3.0.0

### 0.1.0 (in development)

- Module identity: id and name `lamp-module`, own maintainer and repository, version 0.1.0.
- Upgrade script of lamp-module 0.0.x ported to API 2.x at index 0.
- `send_channels` config option: full universe (default) or up to the highest lamp channel. Missing value means full universe, so no upgrade script.
- Lamp model and config fields. Field ids and stored keys are the same as in 0.0.x; `isVisible` functions became `isVisibleExpression`. Default DMX address of a channel field changed from 1 to `lamp * 8 + channel + 1`; this only affects values that were never saved. Invalid and duplicated addresses are logged as warnings on every config update.
- Start-up: lamp defaults are written into the buffer in `init()` before the Art-Net client exists, and the first frame is sent right after `configUpdated()`. 0.0.x sent an all-zero frame first. `configUpdated()` does not touch the buffer, so saving the config keeps the current values.
- vitest with tests, CI test job.
