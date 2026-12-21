import type { CompanionVariableDefinitions, CompanionVariableValues } from '@companion-module/base'
import { toDmxValue } from '../artnet.js'
import type { Lamp } from './model.js'
import type { ChannelUnit, LampUnitState } from './units.js'

/** Round a value in a unit for display: whole numbers for wide ranges (DMX, %, K), one decimal for narrow ones */
export function roundUnitValue(unit: ChannelUnit, value: number): number {
	const decimals = Math.abs(unit.max - unit.min) >= 100 ? 0 : 1
	const factor = 10 ** decimals
	return Math.round(value * factor) / factor + 0
}

/**
 * Variables of the lamp channels:
 * - `lamp_N_channel_C`: DMX value (as in 0.0.x)
 * - `lamp_N_channel_C_value`: value in the channel unit
 * - `lamp_N_channel_C_display`: value in the channel unit with its suffix, eg `4000 K`
 * - `dmx_A`: DMX value of address A, for each address used by a lamp (as in 0.0.x)
 */
export function getLampVariableDefinitions(lamps: readonly Lamp[]): CompanionVariableDefinitions {
	const definitions: CompanionVariableDefinitions = {}
	for (const lamp of lamps) {
		for (const channel of lamp.channels) {
			const name = `${lamp.name} / ${channel.name}`
			definitions[channel.id] = { name: `DMX value: ${name}` }
			definitions[`${channel.id}_value`] = { name: `Value: ${name}` }
			definitions[`${channel.id}_display`] = { name: `Value with unit: ${name}` }
			if (channel.dmx !== null) definitions[`dmx_${channel.dmx}`] = { name: `DMX address ${channel.dmx}` }
		}
	}
	return definitions
}

export function getLampVariableValues(
	lamps: readonly Lamp[],
	data: readonly number[],
	units: LampUnitState,
): CompanionVariableValues {
	const values: CompanionVariableValues = {}
	for (const lamp of lamps) {
		for (const channel of lamp.channels) {
			if (channel.dmx === null) {
				// Ignored channel: as in 0.0.x
				values[channel.id] = 0
				values[`${channel.id}_value`] = undefined
				values[`${channel.id}_display`] = undefined
				continue
			}
			const dmx = toDmxValue(data[channel.dmx - 1] ?? 0)
			const value = roundUnitValue(channel.unit, units.get(channel.unit, channel.dmx - 1, data))
			values[channel.id] = dmx
			values[`${channel.id}_value`] = value
			values[`${channel.id}_display`] = `${value}${channel.unit.suffix}`
			values[`dmx_${channel.dmx}`] = dmx
		}
	}
	return values
}

/** Keeps the last values sent to Companion, so that only changed variables are sent on every transition tick */
export class VariableCache {
	readonly #last = new Map<string, CompanionVariableValues[string]>()

	changed(values: CompanionVariableValues): CompanionVariableValues | null {
		const changed: CompanionVariableValues = {}
		let any = false
		for (const [id, value] of Object.entries(values)) {
			if (this.#last.has(id) && this.#last.get(id) === value) continue
			this.#last.set(id, value)
			changed[id] = value
			any = true
		}
		return any ? changed : null
	}

	clear(): void {
		this.#last.clear()
	}
}
