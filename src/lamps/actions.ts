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

type LampChannelOptions = { lamp: string } & { [key: `lamp_${number}_channel`]: string }

export type LampActionsSchema = {
	lamp_set: { options: LampChannelOptions & { value: number; duration: number } }
	lamp_offset: { options: LampChannelOptions & { value: number; duration: number } }
	lamp_off: { options: { lamp: string; duration: number } }
	lamp_all_off: { options: { duration: number } }
	lamp_defaults_apply: { options: Record<string, never> }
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

function lampField(lamps: readonly Lamp[]): CompanionInputFieldDropdown<'lamp'> {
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
function lampChannelFields(lamps: readonly Lamp[]): CompanionInputFieldDropdown<`lamp_${number}_channel`>[] {
	return lamps.map((lamp) => ({
		type: 'dropdown',
		id: `lamp_${lamp.index}_channel`,
		label: 'Channel',
		default: lamp.channels[0]?.id ?? '',
		choices: lamp.channels.map((channel) => ({ id: channel.id, label: channel.name })),
		isVisibleExpression: `$(options:lamp) == '${lamp.id}'`,
	}))
}

function toNumber(value: unknown): number {
	const num = Number(value)
	return Number.isFinite(num) ? num : 0
}

function parseLampIndex(lampId: unknown): number | null {
	const match = typeof lampId === 'string' ? /^lamp_(\d+)$/.exec(lampId) : null
	return match ? Number(match[1]) : null
}

/** The channel selected in the options of a lamp channel action, or an error message */
function resolveLampChannel(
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

export function GetLampActionDefinitions(self: ModuleInstance): CompanionActionDefinitions<LampActionsSchema> {
	const lamps = parseLamps(self.config)

	return {
		lamp_set: {
			name: 'Lamp: Set channel value',
			options: [
				lampField(lamps),
				...lampChannelFields(lamps),
				{
					type: 'number',
					id: 'value',
					label: `Value (Range 0-${MAX_VALUE})`,
					default: 0,
					min: 0,
					max: MAX_VALUE,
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
				self.transitions.run(channel.dmx! - 1, toNumber(action.options.value), toNumber(action.options.duration))
			},
		},
		lamp_offset: {
			name: 'Lamp: Offset channel value',
			options: [
				lampField(lamps),
				...lampChannelFields(lamps),
				{
					type: 'number',
					id: 'value',
					label: 'Value change',
					description: 'Negative values decrease the channel',
					default: 1,
					min: -MAX_VALUE,
					max: MAX_VALUE,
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
				const target = toDmxValue(self.data[index] + toNumber(action.options.value))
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
		lamp_defaults_apply: {
			name: 'Lamp: Apply defaults',
			description: 'Set all lamp channels to their default values',
			options: [],
			callback: () => {
				self.transitions.stopAll()
				applyLampDefaults(self.data, parseLamps(self.config))
				self.doSend()
			},
		},
	}
}
