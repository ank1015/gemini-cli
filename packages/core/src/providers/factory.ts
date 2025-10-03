/**
 * @license
 * Copyright 2025 Google LLC
 * SPDX-License-Identifier: Apache-2.0
 */

import type { Provider, ProviderConfig } from './types.js';
import { ProviderType } from './types.js';
import { GeminiProvider } from './gemini.js';
import { OpenAIProvider } from './openai.js';
import { AnthropicProvider } from './anthropic.js';
import type { ContentGenerator } from '../core/contentGenerator.js';

export class ProviderFactory {
  /**
   * Create a provider instance based on the configuration
   */
  static createProvider(
    config: ProviderConfig,
    contentGenerator?: ContentGenerator,
  ): Provider {
    switch (config.type) {
      case ProviderType.GEMINI:
        if (!contentGenerator) {
          throw new Error('ContentGenerator is required for Gemini provider');
        }
        return new GeminiProvider(config, contentGenerator);

      case ProviderType.OPENAI:
        return new OpenAIProvider(config);

      case ProviderType.ANTHROPIC:
        return new AnthropicProvider(config);

      default:
        throw new Error(`Unsupported provider type: ${config.type}`);
    }
  }

  /**
   * Get provider type from model name
   */
  static getProviderTypeFromModel(model: string): ProviderType {
    const lowerModel = model.toLowerCase();

    if (lowerModel.startsWith('gemini-')) {
      return ProviderType.GEMINI;
    }

    if (lowerModel.startsWith('gpt-') || lowerModel.includes('openai')) {
      return ProviderType.OPENAI;
    }

    if (lowerModel.startsWith('claude-') || lowerModel.includes('anthropic')) {
      return ProviderType.ANTHROPIC;
    }

    // Default to Gemini for backward compatibility
    return ProviderType.GEMINI;
  }

  /**
   * Create provider configuration from environment variables
   */
  static createConfigFromEnv(model?: string): ProviderConfig {
    const providerType = model
      ? ProviderFactory.getProviderTypeFromModel(model)
      : ProviderType.GEMINI;

    const config: ProviderConfig = {
      type: providerType,
      model,
    };

    switch (providerType) {
      case ProviderType.OPENAI:
        config.apiKey = process.env['OPENAI_API_KEY'];
        config.baseUrl = process.env['OPENAI_BASE_URL'];
        break;

      case ProviderType.ANTHROPIC:
        config.apiKey = process.env['ANTHROPIC_API_KEY'];
        config.baseUrl = process.env['ANTHROPIC_BASE_URL'];
        config.apiVersion = process.env['ANTHROPIC_API_VERSION'];
        break;

      case ProviderType.GEMINI:
        // Gemini configuration is handled separately through ContentGenerator
        break;
    }

    return config;
  }
}
