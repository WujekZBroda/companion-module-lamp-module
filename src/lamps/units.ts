import type { JsonValue } from '@companion-module/base'
import { MAX_VALUE } from '../constants.js'

export type ChannelUnitId =
	'dmx' | 'percent' | 'cct_2700_6500' | 'cct_2700_8000' | 'cct_2800_10000' | 'angle_15_60' | 'custom'

export interface ChannelUnit {
	readonly id: ChannelUnitId
	/** Value sent as DMX 0 */
	readonly min: number
	/** Value sent as DMX 255 */
	readonly max: number
	/** Text shown after the value, eg `%` or ` K` */
	readonly suffix: string
}

export const UNIT_DEFAULT: ChannelUnitId = 'dmx'

const UNITS: Record<Exclude<ChannelUnitId, 'custom'>, ChannelUnit & { label: string }> = {
	dmx: { id: 'dmx', label: 'DMX (0-255)', min: 0, max: MAX_VALUE, suffix: '' },
	percent: { id: 'percent', label: 'Percent (0-100%)', min: 0, max: 100, suffix: '%' },
	cct_2700_6500: { id: 'cct_2700_6500', label: 'Colour temperature 2700-6500 K', min: 2700, max: 6500, suffix: ' K' },
	cct_2700_8000: { id: 'cct_2700_8000', label: 'Colour temperature 2700-8000 K', min: 2700, max: 8000, suffix: ' K' },
	cct_2800_10000: {
		id: 'cct_2800_10000',
		label: 'Colour temperature 2800-10000 K',
		min: 2800,
		max: 10000,
		suffix: ' K',
	},
	angle_15_60: { id: 'angle_15_60', label: 'Angle 15-60°', min: 15, max: 60, suffix: '°' },
}

export const UNIT_CHOICES: { id: ChannelUnitId; label: string }[] = [
	...Object.values(UNITS).map((unit) => ({ id: unit.id, label: unit.label })),
	{ id: 'custom', label: 'Custom range' },
]

/**
 * The unit of a lamp channel, from its config keys (`<prefix>_unit`, and for custom `<prefix>_min`, `_max`, `_suffix`).
 * A missing or unknown unit, or a custom range with min == max, falls back to DMX.
 */
export function parseChannelUnit(config: Readonly<Record<string, JsonValue | undefined>>, prefix: string): ChannelUnit {
	const id = config[`${prefix}_unit`]
	if (id === 'custom') {
		const min = Number(config[`${prefix}_min`])
		const max = Number(config[`${prefix}_max`])
		const suffix = config[`${prefix}_suffix`]
		if (Number.isFinite(min) && Number.isFinite(max) && min !== max) {
			return { id: 'custom', min, max, suffix: typeof suffix === 'string' && suffix ? ` ${suffix.trim()}` : '' }
		}
	} else if (typeof id === 'string' && id in UNITS) {
		const { label: _label, ...unit } = UNITS[id as keyof typeof UNITS]
		return unit
	}
	const { label: _label, ...dmx } = UNITS.dmx
	return dmx
}

/** Clamp a value to the range of the unit (min may be above max for a reversed custom range) */
export function clampToUnit(unit: ChannelUnit, value: number): number {
	const low = Math.min(unit.min, unit.max)
	const high = Math.max(unit.min, unit.max)
	return Math.max(low, Math.min(high, value))
}

/** Convert a value in the unit to DMX (0-255, not rounded) */
export function unitToDmx(unit: ChannelUnit, value: number): number {
	return ((clampToUnit(unit, value) - unit.min) / (unit.max - unit.min)) * MAX_VALUE
}

/** Convert a DMX value (0-255) to the unit */
export function dmxToUnit(unit: ChannelUnit, dmx: number): number {
	const clamped = Math.max(0, Math.min(MAX_VALUE, dmx))
	return unit.min + (clamped / MAX_VALUE) * (unit.max - unit.min)
}

/**
 * Values of lamp channels in their unit, so that repeated offsets in a unit (eg +1%) do not drift from rounding.
 * A stored value is only used while the DMX buffer still holds what it converts to; when something else changed the
 * channel (another action, a preset), the value is read back from the buffer.
 */
export class LampUnitState {
	readonly #values = new Map<number, { value: number; target: number; before: number }>()

	/** Current value of a channel in its unit */
	get(unit: ChannelUnit, dmxIndex: number, data: readonly number[]): number {
		const stored = this.#values.get(dmxIndex)
		const current = data[dmxIndex] ?? 0
		// Still valid if the fade reached its target, or has not started yet (it starts on the next tick)
		if (stored && (Math.round(current) === Math.round(stored.target) || current === stored.before)) {
			return clampToUnit(unit, stored.value)
		}
		return dmxToUnit(unit, current)
	}

	/** Remember the value of a channel in its unit, and return the DMX value to fade to */
	set(unit: ChannelUnit, dmxIndex: number, value: number, data: readonly number[]): number {
		const clamped = clampToUnit(unit, value)
		const target = unitToDmx(unit, clamped)
		this.#values.set(dmxIndex, { value: clamped, target, before: data[dmxIndex] ?? 0 })
		return target
	}

	clear(): void {
		this.#values.clear()
	}
}
