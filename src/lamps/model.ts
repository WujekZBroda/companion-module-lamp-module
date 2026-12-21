import type { JsonValue } from '@companion-module/base'
import { MAX_CHANNEL, MAX_VALUE } from '../constants.js'
import { MAX_CHANNELS_PER_LAMP, MAX_LAMPS } from './constants.js'
import { parseChannelUnit, type ChannelUnit } from './units.js'

/** The stored lamp config keys: lamp_number, lamp_N_name, lamp_N_channel_count, lamp_N_channel_C_{name,dmx,default,range}, lamp_N_presets */
/** Any object holding lamp config keys, such as ModuleConfig */
export type LampConfigSource = Readonly<Record<string, JsonValue | undefined>>

export type LampConfig = {
	[key: `lamp_${string}`]: JsonValue
	lamp_number: number
	preset_slots: number
}

export interface LampChannel {
	/** Option/variable id of the channel: `lamp_N_channel_C` */
	readonly id: string
	readonly lampIndex: number
	/** 0-based index of the channel within its lamp */
	readonly index: number
	readonly name: string
	/** 1-based DMX address, or null when the configured address is invalid */
	readonly dmx: number | null
	/** Value sent when the module starts, 0-255 */
	readonly defaultValue: number
	/** Unit used by actions, variables and feedbacks that work in the channel unit */
	readonly unit: ChannelUnit
}

export interface Lamp {
	/** Option id of the lamp: `lamp_N` */
	readonly id: string
	readonly index: number
	readonly name: string
	readonly channels: readonly LampChannel[]
}

function clampInt(value: JsonValue | undefined, min: number, max: number, fallback: number): number {
	const num = Math.floor(Number(value))
	if (!Number.isFinite(num)) return fallback
	return Math.max(min, Math.min(max, num))
}

function parseDmxAddress(value: JsonValue | undefined): number | null {
	const num = Number(value)
	if (!Number.isInteger(num) || num < 1 || num > MAX_CHANNEL) return null
	return num
}

/** Default DMX address of a channel field: each lamp gets its own block of MAX_CHANNELS_PER_LAMP channels */
export function getDefaultDmxAddress(lampIndex: number, channelIndex: number): number {
	return lampIndex * MAX_CHANNELS_PER_LAMP + channelIndex + 1
}

export function getLampCount(config: LampConfigSource): number {
	return clampInt(config.lamp_number, 0, MAX_LAMPS, 0)
}

export function getChannelCount(config: LampConfigSource, lampIndex: number): number {
	return clampInt(config[`lamp_${lampIndex}_channel_count`], 0, MAX_CHANNELS_PER_LAMP, 0)
}

/** The configured channels of one lamp, in order */
export function getLampChannels(config: LampConfigSource, lampIndex: number): LampChannel[] {
	const channelCount = getChannelCount(config, lampIndex)
	const channels: LampChannel[] = []
	for (let c = 0; c < channelCount; c++) {
		const prefix = `lamp_${lampIndex}_channel_${c}`
		const name = config[`${prefix}_name`]
		channels.push({
			id: prefix,
			lampIndex,
			index: c,
			name: typeof name === 'string' && name.trim() ? name.trim() : `Channel ${c + 1}`,
			dmx: parseDmxAddress(config[`${prefix}_dmx`] ?? getDefaultDmxAddress(lampIndex, c)),
			defaultValue: clampInt(config[`${prefix}_default`], 0, MAX_VALUE, 0),
			unit: parseChannelUnit(config, prefix),
		})
	}
	return channels
}

/** All configured lamps, in order */
export function parseLamps(config: LampConfigSource): Lamp[] {
	const lamps: Lamp[] = []
	const lampCount = getLampCount(config)
	for (let l = 0; l < lampCount; l++) {
		const name = config[`lamp_${l}_name`]
		lamps.push({
			id: `lamp_${l}`,
			index: l,
			name: typeof name === 'string' && name.trim() ? name.trim() : `Lamp ${l + 1}`,
			channels: getLampChannels(config, l),
		})
	}
	return lamps
}

/** Human readable problems with the lamp addresses: invalid addresses and addresses used by more than one channel */
export function validateLampAddresses(lamps: readonly Lamp[]): string[] {
	const problems: string[] = []
	const users = new Map<number, string[]>()

	for (const lamp of lamps) {
		for (const channel of lamp.channels) {
			const label = `${lamp.name} / ${channel.name}`
			if (channel.dmx === null) {
				problems.push(`${label}: invalid DMX address, the channel is ignored`)
				continue
			}
			const list = users.get(channel.dmx) ?? []
			list.push(label)
			users.set(channel.dmx, list)
		}
	}

	for (const [dmx, labels] of [...users.entries()].sort((a, b) => a[0] - b[0])) {
		if (labels.length > 1) problems.push(`DMX address ${dmx} is used by ${labels.join(', ')}`)
	}

	return problems
}
