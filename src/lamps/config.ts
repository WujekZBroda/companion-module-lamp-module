import type { SomeCompanionConfigField } from '@companion-module/base'
import { MAX_CHANNEL, MAX_VALUE } from '../constants.js'
import { DEFAULT_PRESETS_PER_LAMP, MAX_CHANNELS_PER_LAMP, MAX_LAMPS, MAX_PRESETS_PER_LAMP } from './constants.js'
import { getDefaultDmxAddress } from './model.js'
import { UNIT_CHOICES, UNIT_DEFAULT } from './units.js'

/**
 * Lamp config fields. Companion builds the form once, so fields exist for MAX_LAMPS x MAX_CHANNELS_PER_LAMP and are
 * shown or hidden with isVisibleExpression, depending on lamp_number and lamp_N_channel_count.
 * The field ids are the stored config keys and must not change.
 */
export function GetLampConfigFields(): SomeCompanionConfigField[] {
	const fields: SomeCompanionConfigField[] = [
		{
			type: 'number',
			id: 'lamp_number',
			label: 'Number of lamps',
			width: 3,
			default: 1,
			min: 0,
			max: MAX_LAMPS,
			step: 1,
		},
		{
			type: 'number',
			id: 'preset_slots',
			label: 'Preset slots per lamp',
			width: 3,
			default: DEFAULT_PRESETS_PER_LAMP,
			min: 1,
			max: MAX_PRESETS_PER_LAMP,
			step: 1,
		},
	]

	for (let l = 0; l < MAX_LAMPS; l++) {
		const lampVisible = `$(options:lamp_number) > ${l}`

		fields.push(
			{
				type: 'static-text',
				id: `lamp_${l}_header`,
				label: `Lamp ${l + 1}`,
				value: '',
				width: 12,
				isVisibleExpression: lampVisible,
			},
			{
				type: 'textinput',
				id: `lamp_${l}_name`,
				label: 'Name',
				width: 6,
				default: `Lamp ${l + 1}`,
				isVisibleExpression: lampVisible,
			},
			{
				type: 'number',
				id: `lamp_${l}_channel_count`,
				label: 'Number of channels',
				width: 6,
				default: 0,
				min: 0,
				max: MAX_CHANNELS_PER_LAMP,
				step: 1,
				isVisibleExpression: lampVisible,
			},
			{
				// Preset store of the lamp (JSON), written by the preset actions. Kept in the config so that it is
				// included in exports and imports, but never shown.
				type: 'textinput',
				id: `lamp_${l}_presets`,
				label: 'Presets',
				width: 12,
				default: '{}',
				isVisibleExpression: 'false',
			},
		)

		for (let c = 0; c < MAX_CHANNELS_PER_LAMP; c++) {
			const channelVisible = `${lampVisible} && $(options:lamp_${l}_channel_count) > ${c}`

			fields.push(
				{
					type: 'textinput',
					id: `lamp_${l}_channel_${c}_name`,
					label: `Channel ${c + 1} name`,
					width: 4,
					default: `Channel ${c + 1}`,
					isVisibleExpression: channelVisible,
				},
				{
					type: 'number',
					id: `lamp_${l}_channel_${c}_dmx`,
					label: `Channel ${c + 1} DMX address`,
					width: 4,
					default: Math.min(getDefaultDmxAddress(l, c), MAX_CHANNEL),
					min: 1,
					max: MAX_CHANNEL,
					step: 1,
					isVisibleExpression: channelVisible,
				},
				{
					type: 'number',
					id: `lamp_${l}_channel_${c}_default`,
					label: `Channel ${c + 1} default value`,
					width: 4,
					default: 0,
					min: 0,
					max: MAX_VALUE,
					step: 1,
					isVisibleExpression: channelVisible,
				},
				{
					type: 'dropdown',
					id: `lamp_${l}_channel_${c}_unit`,
					label: `Channel ${c + 1} unit`,
					width: 4,
					default: UNIT_DEFAULT,
					choices: UNIT_CHOICES,
					tooltip: 'Unit used by actions, variables and feedbacks that work in the channel unit',
					isVisibleExpression: channelVisible,
				},
				{
					type: 'number',
					id: `lamp_${l}_channel_${c}_min`,
					label: `Channel ${c + 1} value at DMX 0`,
					width: 3,
					default: 0,
					min: -1000000,
					max: 1000000,
					isVisibleExpression: `${channelVisible} && $(options:lamp_${l}_channel_${c}_unit) == 'custom'`,
				},
				{
					type: 'number',
					id: `lamp_${l}_channel_${c}_max`,
					label: `Channel ${c + 1} value at DMX 255`,
					width: 3,
					default: 100,
					min: -1000000,
					max: 1000000,
					isVisibleExpression: `${channelVisible} && $(options:lamp_${l}_channel_${c}_unit) == 'custom'`,
				},
				{
					type: 'textinput',
					id: `lamp_${l}_channel_${c}_suffix`,
					label: `Channel ${c + 1} unit name`,
					width: 2,
					default: '',
					isVisibleExpression: `${channelVisible} && $(options:lamp_${l}_channel_${c}_unit) == 'custom'`,
				},
			)
		}
	}

	return fields
}
