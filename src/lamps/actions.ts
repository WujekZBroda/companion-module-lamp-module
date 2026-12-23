import type {
	CompanionActionDefinitions,
	CompanionInputFieldDropdown,
	CompanionInputFieldNumber,
} from '@companion-module/base'
import type ModuleInstance from '../main.js'
import { MAX_VALUE } from '../constants.js'
import { toDmxValue } from '../artnet.js'
import { applyLampDefaults } from './defaults.js'
import { getLampChannels, parseLamps, type Lamp, type LampChannel } from './model.js'
import { getPresetChoices, getSnapshotChanges, parseLampPresets, presetsConfigKey, snapshotLamp } from './presets.js'

/** `dmx`: the value is DMX 0-255. `channel`: the value is in the unit of the channel, eg % or K */
export type ValueUnit = 'dmx' | 'channel'

export type LampChannelOptions = { lamp: string } & { [key: `lamp_${number}_channel`]: string }

export type LampActionsSchema = {
	lamp_set: { options: LampChannelOptions & { unit: ValueUnit; value: number; duration: number } }
	lamp_offset: { options: LampChannelOptions & { unit: ValueUnit; value: number; duration: number } }
	lamp_off: { options: { lamp: string; duration: number } }
	lamp_all_off: { options: { duration: number } }
	lamp_defaults_apply: { options: Record<string, never> }
	lamp_preset_save: { options: { lamp: string; preset: number } }
	lamp_preset_recall: { options: { lamp: string; preset: number; duration: number } }
	lamp_preset_save_all: { options: { preset: number } }
	lamp_preset_recall_all: { options: { preset: number; duration: number } }
}

const durationField: CompanionInputFieldNumber<'duration'> = {
	type: 'number',
	label: 'Fade time (ms)',
	id: 'duration',
	default: 0,
	min: 0,
	max: Number.MAX_SAFE_INTEGER,
	step: 1,
	clampValues: true,
}

export function lampField(lamps: readonly Lamp[]): CompanionInputFieldDropdown<'lamp'> {
	return {
		type: 'dropdown',
		id: 'lamp',
		label: 'Lamp',
		default: lamps[0]?.id ?? '',
		choices: lamps.map((lamp) => ({ id: lamp.id, label: lamp.name })),
		// Referenced by the isVisibleExpression of the channel fields
		disableAutoExpression: true,
	}
}

/** One channel dropdown per lamp (option id `lamp_N_channel`), shown only while that lamp is selected */
export function lampChannelFields(lamps: readonly Lamp[]): CompanionInputFieldDropdown<`lamp_${number}_channel`>[] {
	return lamps.map((lamp) => ({
		type: 'dropdown',
		id: `lamp_${lamp.index}_channel`,
		label: 'Channel',
		default: lamp.channels[0]?.id ?? '',
		choices: lamp.channels.map((channel) => ({ id: channel.id, label: channel.name })),
		isVisibleExpression: `$(options:lamp) == '${lamp.id}'`,
	}))
}

export const unitField: CompanionInputFieldDropdown<'unit'> = {
	type: 'dropdown',
	id: 'unit',
	label: 'Value in',
	default: 'dmx',
	choices: [
		{ id: 'dmx', label: 'DMX (0-255)' },
		{ id: 'channel', label: 'Channel unit (set in the connection settings)' },
	],
	disableAutoExpression: true,
}

/** Wide enough for any channel unit; the value is clamped to the range of the unit when the action runs */
const UNIT_VALUE_LIMIT = 1000000

function toNumber(value: unknown): number {
	const num = Number(value)
	return Number.isFinite(num) ? num : 0
}

function parseLampIndex(lampId: unknown): number | null {
	const match = typeof lampId === 'string' ? /^lamp_(\d+)$/.exec(lampId) : null
	return match ? Number(match[1]) : null
}

/** The channel selected in the options of a lamp channel action, or an error message */
export function resolveLampChannel(
	self: ModuleInstance,
	options: { lamp?: unknown; [key: string]: unknown },
): LampChannel | string {
	const lampIndex = parseLampIndex(options.lamp)
	if (lampIndex === null) return 'no lamp selected'

	const channelId = options[`lamp_${lampIndex}_channel`]
	const channel = getLampChannels(self.config, lampIndex).find((ch) => ch.id === channelId)
	if (!channel) return `no channel selected for lamp ${lampIndex + 1}`
	if (channel.dmx === null) return `channel "${channel.name}" has an invalid DMX address`
	return channel
}

function fadeChannelsToZero(self: ModuleInstance, channels: readonly LampChannel[], duration: number): number {
	let applied = 0
	for (const channel of channels) {
		if (channel.dmx === null) continue
		self.transitions.run(channel.dmx - 1, 0, duration)
		applied++
	}
	return applied
}

function presetField(self: ModuleInstance): CompanionInputFieldDropdown<'preset'> {
	const choices = getPresetChoices(self.config)
	return { type: 'dropdown', id: 'preset', label: 'Preset slot', default: choices[0].id, choices }
}

function parseSlot(preset: unknown): string | null {
	const slot = Math.floor(Number(preset))
	return Number.isFinite(slot) && slot >= 1 ? String(slot) : null
}

/** Save the current values of the lamps into a preset slot, with a single config save */
function saveLampPresets(self: ModuleInstance, lamps: readonly Lamp[], slot: string): void {
	const newConfig = { ...self.config }
	for (const lamp of lamps) {
		const key = presetsConfigKey(lamp.index)
		const store = parseLampPresets(newConfig[key])
		store[slot] = snapshotLamp(lamp, self.data)
		newConfig[key] = JSON.stringify(store)
	}
	self.config = newConfig
	self.saveConfig(newConfig)
}

/** Fade the lamps to a preset slot. Returns the lamps that had something saved in the slot */
function recallLampPresets(self: ModuleInstance, lamps: readonly Lamp[], slot: string, duration: number): Lamp[] {
	const recalled: Lamp[] = []
	for (const lamp of lamps) {
		const snapshot = parseLampPresets(self.config[presetsConfigKey(lamp.index)])[slot]
		if (!snapshot) continue
		const changes = getSnapshotChanges(lamp, snapshot)
		for (const { index, value } of changes) self.transitions.run(index, value, duration)
		if (changes.length > 0) recalled.push(lamp)
	}
	return recalled
}

export function GetLampActionDefinitions(self: ModuleInstance): CompanionActionDefinitions<LampActionsSchema> {
	const lamps = parseLamps(self.config)

	return {
		lamp_set: {
			name: 'Lamp: Set channel value',
			options: [
				lampField(lamps),
				...lampChannelFields(lamps),
				unitField,
				{
					type: 'number',
					id: 'value',
					label: 'Value',
					description: `DMX 0-${MAX_VALUE}, or a value in the channel unit (eg 4000 for 4000 K)`,
					default: 0,
					min: -UNIT_VALUE_LIMIT,
					max: UNIT_VALUE_LIMIT,
					step: 1,
					clampValues: true,
				},
				durationField,
			],
			callback: (action) => {
				const channel = resolveLampChannel(self, action.options)
				if (typeof channel === 'string') {
					self.log('error', `Lamp: Set channel value: ${channel}`)
					return
				}
				const index = channel.dmx! - 1
				const value = toNumber(action.options.value)
				const target =
					action.options.unit === 'channel' ? self.lampUnits.set(channel.unit, index, value, self.data) : value
				self.transitions.run(index, target, toNumber(action.options.duration))
			},
		},
		lamp_offset: {
			name: 'Lamp: Offset channel value',
			options: [
				lampField(lamps),
				...lampChannelFields(lamps),
				unitField,
				{
					type: 'number',
					id: 'value',
					label: 'Value change',
					description: 'In DMX or in the channel unit (eg -1 for -1%). Negative values decrease the channel',
					default: 1,
					min: -UNIT_VALUE_LIMIT,
					max: UNIT_VALUE_LIMIT,
					step: 1,
					clampValues: true,
				},
				durationField,
			],
			callback: (action) => {
				const channel = resolveLampChannel(self, action.options)
				if (typeof channel === 'string') {
					self.log('error', `Lamp: Offset channel value: ${channel}`)
					return
				}
				const index = channel.dmx! - 1
				const change = toNumber(action.options.value)
				const target =
					action.options.unit === 'channel'
						? self.lampUnits.set(
								channel.unit,
								index,
								self.lampUnits.get(channel.unit, index, self.data) + change,
								self.data,
							)
						: toDmxValue(self.data[index] + change)
				self.transitions.run(index, target, toNumber(action.options.duration))
			},
		},
		lamp_off: {
			name: 'Lamp: Off',
			description: 'Set all channels of a lamp to 0',
			options: [lampField(lamps), durationField],
			callback: (action) => {
				const lampIndex = parseLampIndex(action.options.lamp)
				const lamp = lampIndex === null ? undefined : parseLamps(self.config)[lampIndex]
				if (!lamp) {
					self.log('error', 'Lamp: Off: no lamp selected')
					return
				}
				if (fadeChannelsToZero(self, lamp.channels, toNumber(action.options.duration)) === 0) {
					self.log('warn', `Lamp: Off: ${lamp.name} has no channels with a valid DMX address`)
				}
			},
		},
		lamp_all_off: {
			name: 'Lamp: All off',
			description: 'Set all channels of all lamps to 0',
			options: [durationField],
			callback: (action) => {
				const channels = parseLamps(self.config).flatMap((lamp) => lamp.channels)
				if (fadeChannelsToZero(self, channels, toNumber(action.options.duration)) === 0) {
					self.log('warn', 'Lamp: All off: no lamp channels configured')
				}
			},
		},
		lamp_preset_save: {
			name: 'Lamp: Save preset',
			description: 'Store the current values of a lamp in a preset slot',
			options: [lampField(lamps), presetField(self)],
			callback: (action) => {
				const lampIndex = parseLampIndex(action.options.lamp)
				const lamp = lampIndex === null ? undefined : parseLamps(self.config)[lampIndex]
				const slot = parseSlot(action.options.preset)
				if (!lamp || !slot) {
					self.log('error', 'Lamp: Save preset: no lamp or preset slot selected')
					return
				}
				saveLampPresets(self, [lamp], slot)
				self.log('info', `Saved ${lamp.name} preset ${slot}`)
			},
		},
		lamp_preset_recall: {
			name: 'Lamp: Recall preset',
			options: [lampField(lamps), presetField(self), durationField],
			callback: (action) => {
				const lampIndex = parseLampIndex(action.options.lamp)
				const lamp = lampIndex === null ? undefined : parseLamps(self.config)[lampIndex]
				const slot = parseSlot(action.options.preset)
				if (!lamp || !slot) {
					self.log('error', 'Lamp: Recall preset: no lamp or preset slot selected')
					return
				}
				if (recallLampPresets(self, [lamp], slot, toNumber(action.options.duration)).length === 0) {
					self.log('warn', `Lamp: Recall preset: ${lamp.name} preset ${slot} is empty`)
				}
			},
		},
		lamp_preset_save_all: {
			name: 'Lamp: Save preset for all lamps',
			description: 'Store the current values of every lamp in a preset slot, replacing what was saved there',
			options: [presetField(self)],
			callback: (action) => {
				const slot = parseSlot(action.options.preset)
				const all = parseLamps(self.config).filter((lamp) => lamp.channels.length > 0)
				if (!slot || all.length === 0) {
					self.log('error', 'Lamp: Save preset for all lamps: no preset slot selected or no lamps configured')
					return
				}
				saveLampPresets(self, all, slot)
				self.log('info', `Saved preset ${slot} for ${all.length} lamps`)
			},
		},
		lamp_preset_recall_all: {
			name: 'Lamp: Recall preset for all lamps',
			description: 'Recall a preset slot in every lamp that has something saved in it',
			options: [presetField(self), durationField],
			callback: (action) => {
				const slot = parseSlot(action.options.preset)
				if (!slot) {
					self.log('error', 'Lamp: Recall preset for all lamps: no preset slot selected')
					return
				}
				if (recallLampPresets(self, parseLamps(self.config), slot, toNumber(action.options.duration)).length === 0) {
					self.log('warn', `Lamp: Recall preset for all lamps: preset ${slot} is empty in every lamp`)
				}
			},
		},
		lamp_defaults_apply: {
			name: 'Lamp: Apply defaults',
			description: 'Set all lamp channels to their default values',
			options: [],
			callback: () => {
				self.transitions.stopAll()
				self.lampUnits.clear()
				applyLampDefaults(self.data, parseLamps(self.config))
				self.doSend()
				self.updateLampVariables()
				self.checkAllFeedbacks()
			},
		},
	}
}
