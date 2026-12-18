## Lamp module (Art-Net)

Controls lamps over Art-Net. Based on the Generic Art-Net module.

This module will transmit ArtNet packets to the ip and universe you specify below. If you need multiple universes, use multiple artnet instances.

The Receiver IP can be either:

- The IP address of a single node (unicast). This is the recommended mode.
- A broadcast address, such as `2.255.255.255`, `10.255.255.255`, your subnet broadcast address (eg `192.168.1.255`) or `255.255.255.255`. Every node on the network then receives the data. Use this only on small or dedicated lighting networks.

### Actions

- Set Value: Set a channel in the universe to the specified value
- Set Complex Value: Set multiple channels in the universe to their specified values, written as `channel,value;channel,value;`. A range of channels can be set to the same value, eg `1-20,127;`
- Set Consecutive Values: Set a run of channels starting from a start channel, written as `value,value,value`. Useful for fixtures which use multiple channels, as only the start channel needs changing
- Offset Value: Offset a value by a set amount

Each action can fade to the new value, by setting a fade time.

Any of the numeric fields can use variables and expressions, by switching the field to expression mode. Existing 'by Custom Variable' actions have been converted to the equivalent action using expressions.

### Feedbacks

- Channel Value: The value currently being sent for a channel. This can be stored into a local variable, to show the value on a button

### Channels to send

Art-Net always sends channels from 1 upwards. _Full universe (512)_ (default) sends every channel. _Up to highest lamp channel_ stops after the last channel used by a lamp, which helps when another source controls the upper channels of the same universe. Two sources on one universe only work with a node that merges them (HTP or LTP); otherwise the lamps flicker.

### Notes for developers and reviewers

- This repository is a fork of [bitfocus/companion-module-generic-artnet](https://github.com/bitfocus/companion-module-generic-artnet). Upstream files in `src/` are changed as little as possible; lamp features live in `src/lamps/`. Upstream releases are merged with `git merge upstream/master`, so conflicts should only appear in the few hook lines in upstream files.
- Stack as upstream: TypeScript, ESM, `@companion-module/base` ~2.1, Node 26, Yarn 4. Commands: `yarn build`, `yarn lint`, `yarn test` (vitest, tests in `__tests__` folders), `yarn package`.
- `UpgradeScripts` in `src/upgrades.ts` is append-only. Index 0 is the upgrade script of lamp-module 0.0.x, which existing connections have already run; upstream scripts follow. Any change to action, feedback or config ids or options needs a new script at the end.
- The manifest `legacyIds` does not contain upstream's `artnet`, so Generic Art-Net connections are never migrated into this module.
