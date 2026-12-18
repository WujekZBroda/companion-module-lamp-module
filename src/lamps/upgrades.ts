import type {
	CompanionStaticUpgradeProps,
	CompanionStaticUpgradeResult,
	CompanionUpgradeContext,
} from '@companion-module/base'
import type { ModuleConfig } from '../config.js'

const LEGACY_CHANNEL_NAME = /^lamp_(\d+)_channel_\d+$/

/**
 * Lamp module upgrade script #0, carried over unchanged in behaviour from the production dev module.
 *
 * "Offset Value by Channel Name" used a single flat `channel_name` option (`lamp_N_channel_M`).
 * It was split into a lamp picker (`lamp`) plus a per-lamp channel picker (`lamp_N_channel`),
 * matching "Set Value by lamp channel".
 *
 * Client connections already ran this script (lastUpgradeIndex 0), so it must stay at index 0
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
