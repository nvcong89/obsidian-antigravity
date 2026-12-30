import { App, Notice, PluginSettingTab, SettingDefinitionItem } from 'obsidian';
import { AgyResolver } from '../core/AgyResolver';
import { t } from '../i18n';
import { DEFAULT_SETTINGS, ModelOption, validateSettings } from '../types';
import type AntigravityPlugin from '../main';

const DEBOUNCED_HUB_SETTING_KEYS = new Set([
  'cliPath',
  'proxyUrl',
  'defaultAgent',
  'hubProfile',
  'hubPort',
]);

export class AntigravitySettingTab extends PluginSettingTab {
  private discoveredModels: ModelOption[] | null = null;

  constructor(
    app: App,
    private plugin: AntigravityPlugin,
    private resolver: AgyResolver,
  ) {
    super(app, plugin);
  }

  private getDefaultModelOptions(): Record<string, string> {
    return {
      'gemini-4-neon-xhigh': t('settings.modelGeminiNeonXHigh'),
      'gemini-4-neon-high': t('settings.modelGeminiNeonHigh'),
      'gemini-4-neon-medium': t('settings.modelGeminiNeonMedium'),
      'gemini-4-neon-low': t('settings.modelGeminiNeonLow'),
      'gemini-4-carbon-high': t('settings.modelGeminiCarbonHigh'),
      'gemini-4-carbon-medium': t('settings.modelGeminiCarbonMedium'),
      'gemini-4-carbon-low': t('settings.modelGeminiCarbonLow'),
      'gemini-helium-xhigh': t('settings.modelGeminiHeliumXHigh'),
      'gemini-helium-high': t('settings.modelGeminiHeliumHigh'),
      'gemini-helium-medium': t('settings.modelGeminiHeliumMedium'),
      'gemini-helium-low': t('settings.modelGeminiHeliumLow'),
      'gemini-4-hydrogen-xhigh': t('settings.modelGeminiHydrogenXHigh'),
      'gemini-4-hydrogen-high': t('settings.modelGeminiHydrogenHigh'),
      'gemini-4-hydrogen-medium': t('settings.modelGeminiHydrogenMedium'),
      'gemini-4-hydrogen-low': t('settings.modelGeminiHydrogenLow'),
      'gemini-pro-orchestrator-neon': t('settings.modelOrchestratorNeon'),
      'gemini-pro-orchestrator': t('settings.modelOrchestratorCarbon'),
      'claude-opus-5-5-high': t('settings.modelClaudeOpus55High'),
      'claude-opus-5-5-medium': t('settings.modelClaudeOpus55Medium'),
      'claude-opus-5-5-low': t('settings.modelClaudeOpus55Low'),
      'claude-sonnet-5-5-high': t('settings.modelClaudeSonnet55High'),
      'claude-sonnet-5-5-medium': t('settings.modelClaudeSonnet55Medium'),
      'claude-sonnet-5-5-low': t('settings.modelClaudeSonnet55Low'),
    };
  }

  private getModelOptions(): Record<string, string> {
    const defaultOptions = this.getDefaultModelOptions();
    const options: Record<string, string> = {};

    if (this.discoveredModels && this.discoveredModels.length > 0) {
      for (const model of this.discoveredModels) {
        options[model.id] = defaultOptions[model.id] ?? model.label;
      }
    } else {
      Object.assign(options, defaultOptions);
    }

    const currentModel = this.plugin.settings.model?.trim();
    if (currentModel && !(currentModel in options)) {
      options[currentModel] = currentModel;
    }

    return options;
  }

  async refreshModels(): Promise<void> {
    const target = this.resolver.resolve(this.plugin.settings.cliPath);
    if (!target) {
      new Notice(t('settings.verifyNotFoundNotice'));
      return;
    }

    const result = await this.resolver.listModels(target, this.plugin.settings.proxyUrl);
    if (!result.success) {
      new Notice(t('settings.refreshModelsFailedNotice', { error: result.error }));
      return;
    }

    this.discoveredModels = result.models;
    if (typeof this.update === 'function') {
      this.update();
    }
    new Notice(t('settings.refreshModelsSuccessNotice', { count: result.models.length }));
  }

  override getControlValue(key: string): unknown {
    return (this.plugin.settings as unknown as Record<string, unknown>)[key];
  }

  override async setControlValue(key: string, value: unknown): Promise<void> {
    this.plugin.settings = validateSettings({
      ...this.plugin.settings,
      [key]: value,
    });
    if (key === 'cliPath') {
      this.resolver.clearCache();
      this.discoveredModels = null;
    }
    if (DEBOUNCED_HUB_SETTING_KEYS.has(key)) {
      await this.plugin.saveSettings({ debounceHubRestart: true });
    } else {
      await this.plugin.saveSettings();
    }
    if (key === 'language' && typeof this.update === 'function') {
      this.update();
    }
  }

  override getSettingDefinitions(): SettingDefinitionItem[] {
    return [
      {
        name: t('settings.languageName'),
        desc: t('settings.languageDesc'),
        control: {
          type: 'dropdown',
          key: 'language',
          options: {
            auto: t('settings.languageAuto'),
            en: t('settings.languageEn'),
            'zh-cn': t('settings.languageZhCn'),
            'zh-tw': t('settings.languageZhTw'),
          },
        },
      },
      {
        name: t('settings.cliPathName'),
        desc: t('settings.cliPathDesc'),
        control: {
          type: 'text',
          key: 'cliPath',
          placeholder: t('settings.cliPathPlaceholder'),
        },
      },
      {
        name: t('settings.verifyName'),
        desc: t('settings.verifyDesc'),
        action: () => {
          void (async () => {
            const target = this.resolver.resolve(this.plugin.settings.cliPath);
            if (!target) {
              new Notice(t('settings.verifyNotFoundNotice'));
              return;
            }
            const result = await this.resolver.testExecutable(target);
            if (result.success) {
              new Notice(t('settings.verifySuccessNotice', { version: result.version }));
            } else {
              new Notice(t('settings.verifyFailedNotice', { error: result.error }));
            }
          })();
        },
      },
      {
        name: t('settings.proxyUrlName'),
        desc: t('settings.proxyUrlDesc'),
        control: {
          type: 'text',
          key: 'proxyUrl',
          placeholder: t('settings.proxyUrlPlaceholder'),
        },
      },
      {
        name: t('settings.modelName'),
        desc: t('settings.modelDesc'),
        control: {
          type: 'dropdown',
          key: 'model',
          options: this.getModelOptions(),
        },
      },
      {
        name: t('settings.refreshModelsName'),
        desc: t('settings.refreshModelsDesc'),
        action: () => {
          void this.refreshModels();
        },
      },
      {
        name: t('settings.agentName'),
        desc: t('settings.agentDesc'),
        control: {
          type: 'text',
          key: 'defaultAgent',
          placeholder: t('settings.agentPlaceholder'),
        },
      },
      {
        type: 'group',
        heading: t('settings.groupHub'),
        items: [
          {
            name: t('settings.hubProfileName'),
            desc: t('settings.hubProfileDesc'),
            control: {
              type: 'text',
              key: 'hubProfile',
              placeholder: 'antigravity-obsidian',
            },
          },
          {
            name: t('settings.hubPortName'),
            desc: t('settings.hubPortDesc'),
            control: {
              type: 'number',
              key: 'hubPort',
            },
          },
          {
            name: t('settings.autoStartName'),
            desc: t('settings.autoStartDesc'),
            control: {
              type: 'toggle',
              key: 'autoStartHub',
            },
          },
          {
            name: t('settings.openFileLinksInObsidianName'),
            desc: t('settings.openFileLinksInObsidianDesc'),
            control: {
              type: 'toggle',
              key: 'openFileLinksInObsidian',
            },
          },
        ],
      },
      {
        type: 'group',
        heading: t('settings.groupRules'),
        items: [
          {
            name: t('settings.rulesEnableName'),
            desc: t('settings.rulesEnableDesc'),
            control: {
              type: 'toggle',
              key: 'enableVaultRules',
            },
          },
          {
            name: t('settings.rulesPathName'),
            desc: t('settings.rulesPathDesc'),
            control: {
              type: 'text',
              key: 'customRulesPath',
              placeholder: DEFAULT_SETTINGS.customRulesPath,
            },
          },
        ],
      },
      {
        type: 'group',
        heading: t('settings.groupTasks'),
        items: [
          {
            name: t('settings.allowUnrestrictedName'),
            desc: t('settings.allowUnrestrictedDesc'),
            control: {
              type: 'toggle',
              key: 'allowUnrestrictedTasks',
            },
          },
        ],
      },
    ];
  }
}
