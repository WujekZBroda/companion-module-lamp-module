import {
	FixupNumericOrVariablesValueToExpressions,
	type CompanionStaticUpgradeProps,
	type CompanionStaticUpgradeResult,
	type CompanionUpgradeContext,
	type ExpressionOrValue,
	type JsonValue,
} from '@companion-module/base'
import type { ModuleConfig } from '../config.js'

const LEGACY_CHANNEL_NAME = /^lamp_(\d+)_channel_\d+$/

/**
 * Lamp module upgrade script #0, carried over unchanged in behaviour from lamp-module 0.0.x.
 *
 * "Offset Value by Channel Name" used a single flat `channel_name` option (`lamp_N_channel_M`).
 * It was split into a lamp picker (`lamp`) plus a per-lamp channel picker (`lamp_N_channel`),
 * matching "Set Value by lamp channel".
 *
 * Existing 0.0.x connections have already run it (lastUpgradeIndex 0), so it must stay at index 0
 * of UpgradeScripts and must stay idempotent.
 */
export function upgradeOffsetByChannelName(
	_context: CompanionUpgradeContext<ModuleConfig>,
	props: CompanionStaticUpgradeProps<ModuleConfig, undefined>,
): CompanionStaticUpgradeResult<ModuleConfig, undefined> {
	const res: CompanionStaticUpgradeResult<ModuleConfig, undefined> = {
		updatedConfig: null,
		updatedActions: [],
		updatedFeedbacks: [],
	}

	for (const action of props.actions) {
		if (action.actionId !== 'offset_value_by_channel_name') continue

		const channelName = action.options.channel_name
		if (!channelName || channelName.isExpression || typeof channelName.value !== 'string') continue

		const match = LEGACY_CHANNEL_NAME.exec(channelName.value)
		if (!match) continue

		action.options.lamp = { isExpression: false, value: `lamp_${match[1]}` }
		action.options[`lamp_${match[1]}_channel`] = { isExpression: false, value: channelName.value }
		delete action.options.channel_name
		res.updatedActions.push(action)
	}

	return res
}

type OptionValue = ExpressionOrValue<JsonValue | undefined> | undefined

const SIGNED_VARIABLE = /^([+-])\s*(\$\([^()$]*\))$/

/**
 * Convert a 0.0.x textinput value (number, variable or signed variable as text) to a number field value.
 * - an empty value counts as 0, as in 0.0.x
 * - a variable with a sign (`-$(local:x)`, `+$(local:x)`) becomes a numeric expression, so the sign is kept
 * - anything else goes through FixupNumericOrVariablesValueToExpressions
 */
export function fixupLampNumberValue(value: OptionValue, emptyAsZero = true): OptionValue {
	if (!value || value.isExpression) return value

	if (typeof value.value === 'string') {
		const str = value.value.trim()
		if (emptyAsZero && str === '') return { isExpression: false, value: 0 }

		const signed = SIGNED_VARIABLE.exec(str)
		if (signed) return { isExpression: true, value: signed[1] === '-' ? `-${signed[2]}` : signed[2] }
	} else if (emptyAsZero && value.value == null) {
		return { isExpression: false, value: 0 }
	}

	return FixupNumericOrVariablesValueToExpressions(value)
}

const ACTION_RENAMES: Record<string, string> = {
	set_value_by_lamp_channel: 'lamp_set',
	offset_value_by_channel_name: 'lamp_offset',
	save_lamp_preset: 'lamp_preset_save',
	recall_lamp_preset: 'lamp_preset_recall',
	all_off: 'lamp_all_off',
	apply_lamp_defaults: 'lamp_defaults_apply',
}

/** Number options per (new) action id; `channel` may not default to 0 */
const ACTION_NUMBER_OPTIONS: Record<string, string[]> = {
	set: ['value', 'duration'],
	offset: ['value', 'duration'],
	lamp_set: ['value', 'duration'],
	lamp_offset: ['value', 'duration'],
	lamp_preset_recall: ['duration'],
	lamp_off: ['duration'],
	lamp_all_off: ['duration'],
}

/**
 * Lamp module 0.0.x → 0.1.0.
 * - action ids follow upstream naming (snake_case, lamp_ prefix)
 * - textinput values become number field values (see fixupLampNumberValue)
 * - feedbacks ChannelState / ChannelStateByName become channel_state / lamp_channel_state, dmx_* options renamed
 */
export function upgradeLampModule010(
	_context: CompanionUpgradeContext<ModuleConfig>,
	props: CompanionStaticUpgradeProps<ModuleConfig, undefined>,
): CompanionStaticUpgradeResult<ModuleConfig, undefined> {
	const res: CompanionStaticUpgradeResult<ModuleConfig, undefined> = {
		updatedConfig: null,
		updatedActions: [],
		updatedFeedbacks: [],
	}

	for (const action of props.actions) {
		const newId = ACTION_RENAMES[action.actionId]
		if (newId) action.actionId = newId

		const numberOptions = ACTION_NUMBER_OPTIONS[action.actionId]
		if (!newId && !numberOptions) continue

		if (action.actionId === 'set' || action.actionId === 'offset') {
			action.options.channel = fixupLampNumberValue(action.options.channel, false)
		}
		for (const key of numberOptions ?? []) {
			action.options[key] = fixupLampNumberValue(action.options[key])
		}
		res.updatedActions.push(action)
	}

	for (const feedback of props.feedbacks) {
		if (feedback.feedbackId === 'ChannelState') {
			feedback.feedbackId = 'channel_state'
			feedback.options.channel = fixupLampNumberValue(feedback.options.dmx_channel, false)
			delete feedback.options.dmx_channel
		} else if (feedback.feedbackId === 'ChannelStateByName') {
			feedback.feedbackId = 'lamp_channel_state'
		} else {
			continue
		}
		feedback.options.value = fixupLampNumberValue(feedback.options.dmx_value)
		delete feedback.options.dmx_value
		res.updatedFeedbacks.push(feedback)
	}

	return res
}
