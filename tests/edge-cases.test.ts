import { describe, expect, it, vi } from 'vitest';
import { App } from 'obsidian-test-mocks/obsidian';
import BasesViewExtractPlugin from '../src/main';
import { buildExtract, extractYaml, fenceYaml, normalizeYamlSource, sectionTitle } from '../src/extract';
import { normalizeSettings } from '../src/settings';
import manifest from '../manifest.json';

describe('edge-case hardening', () => {
	it('strips UTF-8 BOM and normalizes CRLF in YAML source', () => {
		const bomCrlf = '\uFEFFviews:\r\n  - type: table\r\n    name: Active\r\n';
		expect(normalizeYamlSource(bomCrlf)).toBe('views:\n  - type: table\n    name: Active\n');
		expect(normalizeYamlSource(null as unknown as string)).toBe('');
		const result = extractYaml(bomCrlf, 'Active');
		expect('error' in result).toBe(false);
		if (!('error' in result)) {
			expect(result.config.views).toEqual([{ type: 'table', name: 'Active' }]);
		}
	});

	it('flags Windows parent paths in context warnings', () => {
		const winParent = 'filters:\n  and:\n    - file.inFolder("..\\Shared")\nviews:\n  - type: table\n    name: Active\n';
		const result = extractYaml(winParent, 'Active');
		expect('error' in result).toBe(false);
		if (!('error' in result)) {
			expect(result.contextWarning).toBe(true);
		}
	});

	it('normalizes CRLF and nullish inputs in fenceYaml, sectionTitle, and buildExtract', () => {
		expect(fenceYaml('views:\r\n  - name: A\r\n')).toBe('```base\nviews:\n  - name: A\n```\n');
		expect(fenceYaml(null as unknown as string)).toBe('```base\n\n```\n');
		expect(sectionTitle(null as unknown as string)).toBe('');
		expect(() => buildExtract('views: []', null as unknown as string[])).toThrow('Select a view.');
	});

	it('trims preset names, deduplicates trimmed names, and normalizes Windows sourcePath', () => {
		const normalized = normalizeSettings({
			presets: [
				{ name: ' Weekly ', sourcePath: 'Bases\\Work.base', source: 'views: []', views: ['Active'] },
				{ name: 'Weekly', sourcePath: 'Bases/Work.base', source: 'views: []', views: ['Active'] },
			],
		});
		expect(normalized.presets).toHaveLength(1);
		expect(normalized.presets[0]).toEqual({
			name: 'Weekly',
			sourcePath: 'Bases/Work.base',
			source: 'views: []',
			views: ['Active'],
		});
	});

	it('blocks openExtract and external settings reload after onunload', async () => {
		const app = App.createConfigured__({ files: {} });
		const plugin = new BasesViewExtractPlugin(app as never, manifest as never);
		const loadSpy = vi.spyOn(plugin, 'loadSettings');
		plugin.onunload();
		expect(plugin.openExtract()).toBeNull();
		await plugin.onExternalSettingsChange();
		expect(loadSpy).not.toHaveBeenCalled();
	});
});
