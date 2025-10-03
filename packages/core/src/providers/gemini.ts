/**
 * @license
 * Copyright 2025 Google LLC
 * SPDX-License-Identifier: Apache-2.0
 */

import type {
  Provider,
  ProviderConfig,
  ProviderMessage,
  ProviderResponse,
  ProviderStreamChunk,
} from './types.js';
import { ProviderType } from './types.js';
import type { ContentGenerator } from '../core/contentGenerator.js';
import type { Content, Part } from '@google/genai';

export class GeminiProvider implements Provider {
  readonly type = ProviderType.GEMINI;
  private contentGenerator: ContentGenerator;
  private model: string;

  constructor(config: ProviderConfig, contentGenerator: ContentGenerator) {
    this.contentGenerator = contentGenerator;
    this.model = config.model || 'gemini-2.5-pro';
  }

  private convertToGeminiContent(messages: ProviderMessage[]): Content[] {
    return messages.map((msg) => {
      const parts: Part[] = [];

      if (typeof msg.content === 'string') {
        parts.push({ text: msg.content });
      } else {
        for (const item of msg.content) {
          if (item.type === 'text' && item.text) {
            parts.push({ text: item.text });
          } else if (item.type === 'function_call' && item.data) {
            parts.push({ functionCall: item.data as never });
          } else if (item.type === 'function_response' && item.data) {
            parts.push({ functionResponse: item.data as never });
          }
        }
      }

      return {
        role: msg.role === 'assistant' ? 'model' : (msg.role === 'system' ? 'user' : 'user'),
        parts,
      };
    });
  }

  private extractTextFromContent(contents: Content[]): string {
    return contents
      .flatMap((c) => c.parts || [])
      .filter((p) => p.text)
      .map((p) => p.text)
      .join('\n');
  }

  async generateContent(
    messages: ProviderMessage[],
    config?: Partial<ProviderConfig>,
  ): Promise<ProviderResponse> {
    const geminiContents = this.convertToGeminiContent(messages);
    const model = (config?.model as string) || this.model;

    const response = await this.contentGenerator.generateContent(
      {
        model,
        contents: geminiContents,
        config: {
          temperature: config?.temperature ?? 0,
          topP: 1,
        },
      },
      'default',
    );

    const candidate = response.candidates?.[0];
    const content = candidate?.content;
    const text = content?.parts
      ?.filter((p) => p.text)
      .map((p) => p.text)
      .join('') || '';

    return {
      content: text,
      finishReason: candidate?.finishReason?.toString(),
      usage: response.usageMetadata
        ? {
            promptTokens: response.usageMetadata.promptTokenCount || 0,
            completionTokens: response.usageMetadata.candidatesTokenCount || 0,
            totalTokens: response.usageMetadata.totalTokenCount || 0,
          }
        : undefined,
    };
  }

  async *generateContentStream(
    messages: ProviderMessage[],
    config?: Partial<ProviderConfig>,
  ): AsyncGenerator<ProviderStreamChunk> {
    const geminiContents = this.convertToGeminiContent(messages);
    const model = (config?.model as string) || this.model;

    const stream = await this.contentGenerator.generateContentStream(
      {
        model,
        contents: geminiContents,
        config: {
          temperature: config?.temperature ?? 0,
          topP: 1,
        },
      },
      'default',
    );

    for await (const chunk of stream) {
      const candidate = chunk.candidates?.[0];
      const content = candidate?.content;
      const text = content?.parts
        ?.filter((p) => p.text)
        .map((p) => p.text)
        .join('') || '';

      if (text) {
        yield {
          content: text,
          finishReason: candidate?.finishReason?.toString(),
          done: !!candidate?.finishReason,
        };
      }

      if (candidate?.finishReason) {
        return;
      }
    }
  }

  async countTokens(messages: ProviderMessage[]): Promise<number> {
    const geminiContents = this.convertToGeminiContent(messages);

    try {
      const response = await this.contentGenerator.countTokens({
        model: this.model,
        contents: geminiContents,
      });
      return response.totalTokens || 0;
    } catch {
      // Fallback to rough estimation if countTokens fails
      const text = messages
        .map((m) => (typeof m.content === 'string' ? m.content : JSON.stringify(m.content)))
        .join(' ');
      return Math.ceil(text.length / 4);
    }
  }

  getModelInfo() {
    const modelInfo: Record<string, { maxTokens: number }> = {
      'gemini-2.5-pro': { maxTokens: 1048576 },
      'gemini-2.5-flash': { maxTokens: 1048576 },
      'gemini-2.5-flash-lite': { maxTokens: 1048576 },
      'gemini-2.0-flash': { maxTokens: 1048576 },
      'gemini-1.5-pro': { maxTokens: 2097152 },
      'gemini-1.5-flash': { maxTokens: 1048576 },
    };

    const info = modelInfo[this.model] || { maxTokens: 1048576 };

    return {
      name: this.model,
      maxTokens: info.maxTokens,
      supportsStreaming: true,
    };
  }
}
