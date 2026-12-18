import { combineRgb, type CompanionFeedbackDefinitions } from '@companion-module/base'
import type ModuleInstance from '../main.js'
import { MAX_CHANNEL } from '../constants.js'
import { toDmxValue } from '../artnet.js'
import { parseLamps } from './model.js'
import { unitToDmx } from './units.js'
import { roundUnitValue } from './variables.js'
import {
	lampChannelFields,
	lampField,
	resolveLampChannel,
	unitField,
	type LampChannelOptions,
	type ValueUnit,
} from './actions.js'

export type LampFeedbacksSchema = {
	channel_state: { type: 'boolean'; options: { channel: number; value: number } }
	lamp_channel_state: { type: 'boolean'; options: LampChannelOptions & { unit: ValueUnit; value: number } }
	lamp_channel_value: { type: 'value'; options: LampChannelOptions & { unit: ValueUnit } }
}

/** Feedback ids to check when channel values change */
export const LAMP_VALUE_FEEDBACKS = ['channel_state', 'lamp_channel_state', 'lamp_channel_value'] as const

const defaultStyle = { bgcolor: combineRgb(255, 0, 0), color: combineRgb(0, 0, 0) }

export function GetLampFeedbackDefinitions(self: ModuleInstance): CompanionFeedbackDefinitions<LampFeedbacksSchema> {
	const lamps = parseLamps(self.config)

	return {
		channel_state: {
			name: 'Channel state',
			description: 'Active while a channel is sent with the given DMX value',
			type: 'boolean',
			defaultStyle,
			options: [
				{
					type: 'number',
					label: `Channel (1-${MAX_CHANNEL})`,
					id: 'channel',
					default: 1,
					min: 1,
					max: MAX_CHANNEL,
					step: 1,
					asInteger: true,
				},
				{ type: 'number', label: 'DMX value', id: 'value', default: 0, min: 0, max: 255, step: 1, clampValues: true },
			],
			callback: (feedback) => {
				const current = self.data[Math.floor(feedback.options.channel) - 1]
				return current !== undefined && toDmxValue(current) === toDmxValue(feedback.options.value)
			},
		},
		lamp_channel_state: {
			name: 'Lamp: Channel state',
			description: 'Active while a lamp channel is at the given value',
			type: 'boolean',
			defaultStyle,
			options: [
				lampField(lamps),
				...lampChannelFields(lamps),
				unitField,
				{
					type: 'number',
					label: 'Value',
					id: 'value',
					default: 0,
					min: -1000000,
					max: 1000000,
					step: 1,
				},
			],
			callback: (feedback) => {
				const channel = resolveLampChannel(self, feedback.options)
				if (typeof channel === 'string' || channel.dmx === null) return false
				const value = Number(feedback.options.value)
				if (!Number.isFinite(value)) return false
				// Compared as sent: the value in the unit is converted to DMX and rounded
				const expected = feedback.options.unit === 'channel' ? unitToDmx(channel.unit, value) : value
				return toDmxValue(self.data[channel.dmx - 1]) === toDmxValue(expected)
			},
		},
		lamp_channel_value: {
			name: 'Lamp: Channel value',
			description:
				'The current value of a lamp channel, in DMX or in the channel unit. Store this in a local variable to show it on a button',
			type: 'value',
			options: [lampField(lamps), ...lampChannelFields(lamps), unitField],
			callback: (feedback) => {
				const channel = resolveLampChannel(self, feedback.options)
				if (typeof channel === 'string' || channel.dmx === null) return null
				const index = channel.dmx - 1
				return feedback.options.unit === 'channel'
					? roundUnitValue(channel.unit, self.lampUnits.get(channel.unit, index, self.data))
					: toDmxValue(self.data[index])
			},
		},
	}
}
