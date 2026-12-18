import { describe, expect, it } from 'vitest'
import type { CompanionMigrationAction, CompanionStaticUpgradeProps } from '@companion-module/base'
import type { ModuleConfig } from '../../config.js'
import { UpgradeScripts } from '../../upgrades.js'
import { upgradeOffsetByChannelName } from '../upgrades.js'

function makeAction(actionId: string, options: CompanionMigrationAction['options']): CompanionMigrationAction {
	return { id: 'a1', controlId: 'bank:1-1-1', actionId, options }
}

function makeProps(actions: CompanionMigrationAction[]): CompanionStaticUpgradeProps<ModuleConfig, undefined> {
	return { config: null, secrets: null, actions, feedbacks: [] }
}

const context = { currentConfig: {} as ModuleConfig }

describe('UpgradeScripts order', () => {
	it('keeps the production lamp script at index 0', () => {
		expect(UpgradeScripts[0]).toBe(upgradeOffsetByChannelName)
	})
})

describe('upgradeOffsetByChannelName', () => {
	it('splits channel_name into lamp and per-lamp channel', () => {
		const action = makeAction('offset_value_by_channel_name', {
			channel_name: { isExpression: false, value: 'lamp_2_channel_5' },
			value: { isExpression: false, value: '-$(local:dmx_value)' },
		})

		const res = upgradeOffsetByChannelName(context, makeProps([action]))

		expect(res.updatedActions).toHaveLength(1)
		expect(action.options).toEqual({
			lamp: { isExpression: false, value: 'lamp_2' },
			lamp_2_channel: { isExpression: false, value: 'lamp_2_channel_5' },
			value: { isExpression: false, value: '-$(local:dmx_value)' },
		})
	})

	it('leaves actions already in the production format untouched', () => {
		const options = {
			lamp: { isExpression: false, value: 'lamp_0' },
			lamp_0_channel: { isExpression: false, value: 'lamp_0_channel_1' },
		}
		const action = makeAction('offset_value_by_channel_name', structuredClone(options))

		const res = upgradeOffsetByChannelName(context, makeProps([action]))

		expect(res.updatedActions).toHaveLength(0)
		expect(action.options).toEqual(options)
	})

	it('ignores other actions, expressions and unknown values', () => {
		const actions = [
			makeAction('set', { channel_name: { isExpression: false, value: 'lamp_0_channel_0' } }),
			makeAction('offset_value_by_channel_name', { channel_name: { isExpression: true, value: '$(x:y)' } }),
			makeAction('offset_value_by_channel_name', { channel_name: { isExpression: false, value: 'other' } }),
		]

		const res = upgradeOffsetByChannelName(context, makeProps(actions))

		expect(res.updatedActions).toHaveLength(0)
	})
})
