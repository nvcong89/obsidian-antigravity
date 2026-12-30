import { DEFAULT_SETTINGS, validateSettings } from '../../src/types';
import { AntigravitySettingTab } from '../../src/settings/AntigravitySettingTab';
import { AgyResolver } from '../../src/core/AgyResolver';

describe('validateSettings', () => {
  it('returns default settings when input is null or non-object', () => {
    expect(validateSettings(null)).toEqual(DEFAULT_SETTINGS);
    expect(validateSettings(undefined)).toEqual(DEFAULT_SETTINGS);
    expect(validateSettings('not an object')).toEqual(DEFAULT_SETTINGS);
    expect(validateSettings(12345)).toEqual(DEFAULT_SETTINGS);
  });

  it('returns default settings when input is empty object', () => {
    expect(validateSettings({})).toEqual(DEFAULT_SETTINGS);
  });

  it('validates hubPort and falls back to default on invalid types or ranges', () => {
    // String port
    expect(validateSettings({ hubPort: '8080' }).hubPort).toBe(DEFAULT_SETTINGS.hubPort);
    // Negative port
    expect(validateSettings({ hubPort: -1 }).hubPort).toBe(DEFAULT_SETTINGS.hubPort);
    // Out of range port
    expect(validateSettings({ hubPort: 70000 }).hubPort).toBe(DEFAULT_SETTINGS.hubPort);
    // Non-integer float
    expect(validateSettings({ hubPort: 8080.5 }).hubPort).toBe(DEFAULT_SETTINGS.hubPort);
    // Valid ports
    expect(validateSettings({ hubPort: 0 }).hubPort).toBe(0);
    expect(validateSettings({ hubPort: 8080 }).hubPort).toBe(8080);
    expect(validateSettings({ hubPort: 65535 }).hubPort).toBe(65535);
  });

  it('drops the legacy effort field from persisted settings', () => {
    // Reasoning level is baked into the model ID, and passing --effort
    // alongside a suffixed model makes the CLI reject the whole selection.
    const validated = validateSettings({ effort: 'high' });
    expect(Object.prototype.hasOwnProperty.call(validated, 'effort')).toBe(false);
  });

  it('validates openFileLinksInObsidian boolean and defaults to false', () => {
    expect(DEFAULT_SETTINGS.openFileLinksInObsidian).toBe(false);
    expect(validateSettings({}).openFileLinksInObsidian).toBe(false);
    expect(validateSettings({ openFileLinksInObsidian: 'yes' }).openFileLinksInObsidian).toBe(false);
    expect(validateSettings({ openFileLinksInObsidian: false }).openFileLinksInObsidian).toBe(false);
    expect(validateSettings({ openFileLinksInObsidian: true }).openFileLinksInObsidian).toBe(true);
  });

  it('validates autoStartHub boolean and falls back on non-boolean', () => {
    expect(validateSettings({ autoStartHub: 'yes' }).autoStartHub).toBe(false);
    expect(validateSettings({ autoStartHub: 1 }).autoStartHub).toBe(false);
    expect(validateSettings({ autoStartHub: true }).autoStartHub).toBe(true);
    expect(validateSettings({ autoStartHub: false }).autoStartHub).toBe(false);
  });

  it('validates hubProfile and sanitizes against traversal/invalid characters', () => {
    expect(validateSettings({ hubProfile: '../../escape' }).hubProfile).toBe(DEFAULT_SETTINGS.hubProfile);
    expect(validateSettings({ hubProfile: 'has spaces' }).hubProfile).toBe(DEFAULT_SETTINGS.hubProfile);
    expect(validateSettings({ hubProfile: 'bad/slash' }).hubProfile).toBe(DEFAULT_SETTINGS.hubProfile);
    expect(validateSettings({ hubProfile: 'valid-profile_2' }).hubProfile).toBe('valid-profile_2');
  });

  it('validates proxyUrl and trims whitespace', () => {
    expect(validateSettings({ proxyUrl: '  http://127.0.0.1:7897  ' }).proxyUrl).toBe('http://127.0.0.1:7897');
    expect(validateSettings({ proxyUrl: 12345 }).proxyUrl).toBe(DEFAULT_SETTINGS.proxyUrl);
    expect(validateSettings({}).proxyUrl).toBe('');
  });

  it('validates boolean security flags', () => {
    expect(validateSettings({ allowUnrestrictedTasks: 'true' }).allowUnrestrictedTasks).toBe(false);
    expect(validateSettings({ allowUnrestrictedTasks: true }).allowUnrestrictedTasks).toBe(true);

    expect(validateSettings({ unrestrictedConfirmed: 'yes' }).unrestrictedConfirmed).toBe(false);
    expect(validateSettings({ unrestrictedConfirmed: true }).unrestrictedConfirmed).toBe(true);
  });

  it('tracks hub and task unrestricted confirmations independently', () => {
    expect(validateSettings({ hubUnrestrictedConfirmed: 'yes' }).hubUnrestrictedConfirmed).toBe(false);
    expect(validateSettings({ hubUnrestrictedConfirmed: true }).hubUnrestrictedConfirmed).toBe(true);

    // Confirming one path must not authorise the other; a hub session is
    // interactive and its approval covers far more than a single task.
    const taskOnly = validateSettings({ unrestrictedConfirmed: true });
    expect(taskOnly.unrestrictedConfirmed).toBe(true);
    expect(taskOnly.hubUnrestrictedConfirmed).toBe(false);

    const hubOnly = validateSettings({ hubUnrestrictedConfirmed: true });
    expect(hubOnly.unrestrictedConfirmed).toBe(false);
    expect(hubOnly.hubUnrestrictedConfirmed).toBe(true);
  });

  it('preserves valid custom fields while falling back on invalid fields', () => {
    const raw = {
      model: 'claude-sonnet-5-5-high',
      hubPort: 'not-a-number',
      cliPath: '  /usr/local/bin/agy  ',
      customRulesPath: 'rules/AGENTS.md',
    };

    const validated = validateSettings(raw);
    expect(validated.model).toBe('claude-sonnet-5-5-high');
    expect(validated.hubPort).toBe(0);
    expect(validated.cliPath).toBe('/usr/local/bin/agy');
    expect(validated.customRulesPath).toBe('rules/AGENTS.md');
    expect(validated.enableVaultRules).toBe(true);
  });

  it('migrates legacy sunsetted models to default model', () => {
    expect(validateSettings({ model: 'gemini-3.8-flash-high' }).model).toBe(DEFAULT_SETTINGS.model);
    expect(validateSettings({ model: 'gemini-3.8-flash-medium' }).model).toBe(DEFAULT_SETTINGS.model);
    expect(validateSettings({ model: 'gemini-3.8-flash-low' }).model).toBe(DEFAULT_SETTINGS.model);
    expect(validateSettings({ model: 'gemini-3.7-flash-high' }).model).toBe(DEFAULT_SETTINGS.model);
    expect(validateSettings({ model: 'gemini-3.6-flash-medium' }).model).toBe(DEFAULT_SETTINGS.model);
    expect(validateSettings({ model: 'gemini-3.1-pro-high' }).model).toBe(DEFAULT_SETTINGS.model);
    expect(validateSettings({ model: 'claude-sonnet-4-6' }).model).toBe(DEFAULT_SETTINGS.model);
    expect(validateSettings({ model: 'claude-opus-4-6-thinking' }).model).toBe(DEFAULT_SETTINGS.model);
    expect(validateSettings({ model: 'gpt-oss-120b-medium' }).model).toBe(DEFAULT_SETTINGS.model);

    expect(validateSettings({ model: 'gemini-4-neon-high' }).model).toBe('gemini-4-neon-high');
    expect(validateSettings({ model: 'gemini-4-neon-xhigh' }).model).toBe('gemini-4-neon-xhigh');
    expect(validateSettings({ model: 'gemini-pro-orchestrator-neon' }).model).toBe('gemini-pro-orchestrator-neon');
    expect(validateSettings({ model: 'claude-sonnet-5-5-high' }).model).toBe('claude-sonnet-5-5-high');
    expect(validateSettings({ model: 'custom-future-model-high' }).model).toBe('custom-future-model-high');
  });
});

describe('AntigravitySettingTab', () => {
  let mockPlugin: any;
  let resolver: AgyResolver;
  let tab: AntigravitySettingTab;

  beforeEach(() => {
    mockPlugin = {
      app: {},
      settings: {
        ...DEFAULT_SETTINGS,
        allowUnrestrictedTasks: true,
        unrestrictedConfirmed: true,
        hubUnrestrictedConfirmed: true,
      },
      saveData: jest.fn().mockResolvedValue(undefined),
      saveSettings: jest.fn().mockImplementation(async function () {
        if (!this.settings.allowUnrestrictedTasks) {
          this.settings.unrestrictedConfirmed = false;
          this.settings.hubUnrestrictedConfirmed = false;
        }
        await this.saveData(this.settings);
      }),
    };
    resolver = new AgyResolver({
      existsSync: () => false,
      statSync: () => ({ isFile: () => false }),
      accessSync: () => {},
    });
    tab = new AntigravitySettingTab({} as any, mockPlugin, resolver);
  });

  it('reads setting value via getControlValue', () => {
    expect(tab.getControlValue('model')).toBe(DEFAULT_SETTINGS.model);
    expect(tab.getControlValue('allowUnrestrictedTasks')).toBe(true);
  });

  it('mutates settings and delegates to plugin.saveSettings via setControlValue', async () => {
    await tab.setControlValue('model', 'claude-sonnet-5-5-high');
    expect(mockPlugin.settings.model).toBe('claude-sonnet-5-5-high');
    expect(mockPlugin.saveSettings).toHaveBeenCalledTimes(1);
  });

  it('re-arms consent when allowUnrestrictedTasks is toggled off via setControlValue', async () => {
    expect(mockPlugin.settings.unrestrictedConfirmed).toBe(true);
    expect(mockPlugin.settings.hubUnrestrictedConfirmed).toBe(true);

    await tab.setControlValue('allowUnrestrictedTasks', false);

    expect(mockPlugin.settings.allowUnrestrictedTasks).toBe(false);
    expect(mockPlugin.settings.unrestrictedConfirmed).toBe(false);
    expect(mockPlugin.settings.hubUnrestrictedConfirmed).toBe(false);
    expect(mockPlugin.saveSettings).toHaveBeenCalledTimes(1);
  });

  it('triggers update() when language setting changes', async () => {
    const updateSpy = jest.spyOn(tab, 'update').mockImplementation(() => {});

    await tab.setControlValue('language', 'zh-cn');

    expect(mockPlugin.settings.language).toBe('zh-cn');
    expect(mockPlugin.saveSettings).toHaveBeenCalledTimes(1);
    expect(updateSpy).toHaveBeenCalledTimes(1);

    updateSpy.mockRestore();
  });

  it('normalizes invalid hubPort and hubProfile through validateSettings in setControlValue', async () => {
    await tab.setControlValue('hubPort', -1);
    expect(mockPlugin.settings.hubPort).toBe(DEFAULT_SETTINGS.hubPort);

    await tab.setControlValue('hubPort', 99999);
    expect(mockPlugin.settings.hubPort).toBe(DEFAULT_SETTINGS.hubPort);

    await tab.setControlValue('hubPort', Number.NaN);
    expect(mockPlugin.settings.hubPort).toBe(DEFAULT_SETTINGS.hubPort);

    await tab.setControlValue('hubProfile', '../evil profile');
    expect(mockPlugin.settings.hubProfile).toBe(DEFAULT_SETTINGS.hubProfile);

    await tab.setControlValue('hubProfile', '  custom-profile_1  ');
    expect(mockPlugin.settings.hubProfile).toBe('custom-profile_1');
  });

  it('defaults defaultAgent to empty string so --agent is omitted for new installs', () => {
    expect(DEFAULT_SETTINGS.defaultAgent).toBe('');
    expect(validateSettings({}).defaultAgent).toBe('');
  });

  it('uses example placeholder for defaultAgent control in setting definitions', () => {
    const defs = tab.getSettingDefinitions();
    const agentDef = defs.find((d: any) => d.control?.key === 'defaultAgent') as any;
    expect(agentDef?.control?.placeholder).toBe('e.g. omarchy-vault');
  });

  it('clears AgyResolver cache when cliPath changes via setControlValue', async () => {
    const clearSpy = jest.spyOn(resolver, 'clearCache');

    await tab.setControlValue('cliPath', '/custom/bin/agy');
    expect(clearSpy).toHaveBeenCalledTimes(1);
    expect(mockPlugin.settings.cliPath).toBe('/custom/bin/agy');

    await tab.setControlValue('cliPath', '');
    expect(clearSpy).toHaveBeenCalledTimes(2);
    expect(mockPlugin.settings.cliPath).toBe('');
    expect(mockPlugin.saveSettings).toHaveBeenCalledWith({ debounceHubRestart: true });

    clearSpy.mockRestore();
  });

  it('debounces hub restart for text/number hub settings but applies permission and file-link toggles immediately', async () => {
    await tab.setControlValue('proxyUrl', 'http://127.0.0.1:7897');
    expect(mockPlugin.saveSettings).toHaveBeenLastCalledWith({ debounceHubRestart: true });

    await tab.setControlValue('hubProfile', 'custom-profile');
    expect(mockPlugin.saveSettings).toHaveBeenLastCalledWith({ debounceHubRestart: true });

    await tab.setControlValue('allowUnrestrictedTasks', false);
    expect(mockPlugin.saveSettings).toHaveBeenLastCalledWith();

    await tab.setControlValue('openFileLinksInObsidian', false);
    expect(mockPlugin.saveSettings).toHaveBeenLastCalledWith();
  });

  it('includes openFileLinksInObsidian toggle in hub settings group', () => {
    const defs = tab.getSettingDefinitions();
    const hubGroup = defs.find((d: any) => d.type === 'group' && Array.isArray(d.items)) as any;
    const linkToggle = hubGroup?.items?.find((item: any) => item.control?.key === 'openFileLinksInObsidian');
    expect(linkToggle?.control?.type).toBe('toggle');
  });

  it('exposes the updated 23 fallback models and preserves custom saved model IDs in dropdown options', () => {
    const defs = tab.getSettingDefinitions();
    const modelDef = defs.find((d: any) => d.control?.key === 'model') as any;
    const optionKeys = Object.keys(modelDef.control.options);

    expect(optionKeys).toHaveLength(23);
    expect(optionKeys).toContain('gemini-4-neon-high');
    expect(optionKeys).toContain('gemini-4-carbon-high');
    expect(optionKeys).toContain('gemini-helium-xhigh');
    expect(optionKeys).toContain('gemini-4-hydrogen-high');
    expect(optionKeys).toContain('gemini-pro-orchestrator-neon');
    expect(optionKeys).toContain('claude-opus-5-5-high');
    expect(optionKeys).toContain('claude-sonnet-5-5-high');

    // A custom saved model ID not in the static list should still appear in options
    mockPlugin.settings.model = 'custom-future-model-high';
    const customDefs = tab.getSettingDefinitions();
    const customModelDef = customDefs.find((d: any) => d.control?.key === 'model') as any;
    expect(customModelDef.control.options['custom-future-model-high']).toBe('custom-future-model-high');
  });

  it('refreshes model dropdown dynamically from agy models and resets cache when cliPath changes', async () => {
    jest.spyOn(resolver, 'resolve').mockReturnValue('/bin/agy');
    const listSpy = jest.spyOn(resolver, 'listModels').mockResolvedValue({
      success: true,
      models: [
        { id: 'gemini-4-neon-high', label: 'Gemini Neon (High)' },
        { id: 'gemini-5-nova-high', label: 'Gemini Nova (High)' },
      ],
    });
    const updateSpy = jest.spyOn(tab, 'update').mockImplementation(() => {});

    await tab.refreshModels();

    expect(listSpy).toHaveBeenCalledWith('/bin/agy', mockPlugin.settings.proxyUrl);
    expect(updateSpy).toHaveBeenCalledTimes(1);

    const defs = tab.getSettingDefinitions();
    const modelDef = defs.find((d: any) => d.control?.key === 'model') as any;
    expect(modelDef.control.options['gemini-4-neon-high']).toBe('Gemini Neon (high)');
    expect(modelDef.control.options['gemini-5-nova-high']).toBe('Gemini Nova (High)');

    // Changing cliPath clears the discovered models cache back to fallback list
    await tab.setControlValue('cliPath', '/other/agy');
    const resetDefs = tab.getSettingDefinitions();
    const resetModelDef = resetDefs.find((d: any) => d.control?.key === 'model') as any;
    expect(Object.keys(resetModelDef.control.options)).toHaveLength(23);
    expect(resetModelDef.control.options['gemini-5-nova-high']).toBeUndefined();

    updateSpy.mockRestore();
  });

  it('keeps fallback model list when refreshModels fails or binary is not found', async () => {
    jest.spyOn(resolver, 'resolve').mockReturnValueOnce(null).mockReturnValueOnce('/bin/agy');
    jest.spyOn(resolver, 'listModels').mockResolvedValue({
      success: false,
      models: [],
      error: 'CLI error',
    });
    const updateSpy = jest.spyOn(tab, 'update').mockImplementation(() => {});

    await tab.refreshModels();
    await tab.refreshModels();

    expect(updateSpy).not.toHaveBeenCalled();
    const defs = tab.getSettingDefinitions();
    const modelDef = defs.find((d: any) => d.control?.key === 'model') as any;
    expect(Object.keys(modelDef.control.options)).toHaveLength(23);

    updateSpy.mockRestore();
  });
});

