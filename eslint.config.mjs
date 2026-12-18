import { generateEslintConfig } from '@companion-module/tools/eslint/config.mjs'

const baseConfig = await generateEslintConfig({
	enableTypescript: true,
})

export default [
	...baseConfig,
	{
		// Tests may import dev dependencies such as vitest
		files: ['**/__tests__/**/*', '**/*.spec.ts'],
		rules: {
			'n/no-unpublished-import': 'off',
		},
	},
]
