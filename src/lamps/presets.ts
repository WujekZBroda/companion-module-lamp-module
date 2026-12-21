import type { JsonValue } from '@companion-module/base'
import { toDmxValue } from '../artnet.js'
import { DEFAULT_PRESETS_PER_LAMP, MAX_PRESETS_PER_LAMP } from './constants.js'
import type { Lamp } from './model.js'

/**
 * Presets of one lamp, stored as JSON in the config key `lamp_N_presets` (so they move with config export/import):
 * `{ "<slot>": { "<channel index>": <dmx value> } }`, eg `{ "1": { "0": 128, "1": 200 } }`.
 * Presets are keyed by the channel index within the lamp, not the DMX address, so re-addressing a lamp keeps them.
 */
export type LampPresetStore = Record<string, Record<string, number>>

export function presetsConfigKey(lampIndex: number): `lamp_${number}_presets` {
	return `lamp_${lampIndex}_presets`
}

export function parseLampPresets(raw: JsonValue | undefined): LampPresetStore {
	let parsed: unknown = raw
	if (typeof raw === 'string') {
		if (raw.trim() === '') return {}
		try {
			parsed = JSON.parse(raw)
		} catch {
			return {}
		}
	}
	if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {}

	const store: LampPresetStore = {}
	for (const [slot, snapshot] of Object.entries(parsed)) {
		if (!snapshot || typeof snapshot !== 'object' || Array.isArray(snapshot)) continue
		const values: Record<string, number> = {}
		for (const [channel, value] of Object.entries(snapshot as Record<string, unknown>)) {
			if (Number.isFinite(Number(value))) values[channel] = toDmxValue(value)
		}
		store[slot] = values
	}
	return store
}

export function getPresetSlotCount(config: Readonly<Record<string, JsonValue | undefined>>): number {
	const count = Math.floor(Number(config.preset_slots))
	if (!Number.isFinite(count)) return DEFAULT_PRESETS_PER_LAMP
	return Math.max(1, Math.min(MAX_PRESETS_PER_LAMP, count))
}

export function getPresetChoices(
	config: Readonly<Record<string, JsonValue | undefined>>,
): { id: number; label: string }[] {
	const choices: { id: number; label: string }[] = []
	for (let i = 1; i <= getPresetSlotCount(config); i++) choices.push({ id: i, label: `Preset ${i}` })
	return choices
}

/** Current DMX values of the lamp channels, keyed by channel index. Channels with an invalid address are 0 */
export function snapshotLamp(lamp: Lamp, data: readonly number[]): Record<string, number> {
	const snapshot: Record<string, number> = {}
	for (const channel of lamp.channels) {
		snapshot[String(channel.index)] = channel.dmx === null ? 0 : toDmxValue(data[channel.dmx - 1])
	}
	return snapshot
}

/** The DMX changes to recall a snapshot: 0-based buffer index and value, for channels that are in the snapshot */
export function getSnapshotChanges(
	lamp: Lamp,
	snapshot: Readonly<Record<string, number>>,
): { index: number; value: number }[] {
	const changes: { index: number; value: number }[] = []
	for (const channel of lamp.channels) {
		const value = snapshot[String(channel.index)]
		if (value === undefined || channel.dmx === null) continue
		changes.push({ index: channel.dmx - 1, value })
	}
	return changes
}
