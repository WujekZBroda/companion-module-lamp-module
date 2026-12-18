# companion-module-lamp-module

Lamp module for [Bitfocus Companion](https://bitfocus.io/companion): control lamps (fixtures made of several DMX channels) over Art-Net.

This repository is a fork of [bitfocus/companion-module-generic-artnet](https://github.com/bitfocus/companion-module-generic-artnet) (v3.0.0). Upstream files are kept as close to the original as possible and lamp features live in `src/lamps/`, so upstream releases can be merged with `git merge upstream/master`.

Status: version 0.1.0 is in development. The lamp features of the previous dev module (v0.0.1 and the production build) are being ported stage by stage; until then this build behaves like generic-artnet.

## Development

Requires Node.js 26 and Yarn 4 (via corepack).

```sh
corepack enable
yarn install
yarn build      # compile TypeScript to dist/
yarn lint
yarn test       # unit tests (vitest)
yarn package    # build the module package (.tgz)
```

## Upgrade scripts

Every change to action, feedback or config ids or options needs an upgrade script. `UpgradeScripts` in `src/upgrades.ts` is append-only; index 0 is the script from the production dev module and must stay first.

## License

MIT, see [LICENSE](LICENSE). User documentation is in [companion/HELP.md](companion/HELP.md).
