/**
 * @license
 * Copyright 2025 Google LLC
 * SPDX-License-Identifier: Apache-2.0
 */

import type {
  CountTokensResponse,
  GenerateContentResponse,
  GenerateContentParameters,
  CountTokensParameters,
  EmbedContentResponse,
  EmbedContentParameters,
  Content,
  Part,
} from '@google/genai';
import type { ContentGenerator } from './contentGenerator.js';
import { ProviderFactory, ProviderType } from '../providers/index.js';
import type { Provider, ProviderConfig } from '../providers/types.js';

/**
 * Content generator that wraps external providers (OpenAI, Anthropic)
 * and translates between their format and Gemini's format
 */
export class ExternalContentGenerator implements ContentGenerator {
  private provider: Provider;

  constructor(config: ProviderConfig) {
    this.provider = ProviderFactory.createProvider(config);
  }

  private convertGeminiToProviderMessages(contents: Content[]) {
    return contents.map((content) => {
      const messageContent: string[] = [];

      for (const part of content.parts || []) {
        if (part.text) {
          messageContent.push(part.text);
        }
      }

      return {
        role: content.role === 'model' ? ('assistant' as const) : (content.role === 'user' ? ('user' as const) : ('system' as const)),
        content: messageContent.join('\n'),
      };
    });
  }

  private convertProviderToGeminiResponse(
    providerResponse: { content: string; finishReason?: string; usage?: { promptTokens: number; completionTokens: number; totalTokens: number } },
  ): GenerateContentResponse {
    return {
      candidates: [
        {
          content: {
            role: 'model',
            parts: [{ text: providerResponse.content }],
          },
          finishReason: providerResponse.finishReason as never,
          index: 0,
        },
      ],
      usageMetadata: providerResponse.usage
        ? {
            promptTokenCount: providerResponse.usage.promptTokens,
            candidatesTokenCount: providerResponse.usage.completionTokens,
            totalTokenCount: providerResponse.usage.totalTokens,
          }
        : undefined,
    } as GenerateContentResponse;
  }

  async generateContent(
    request: GenerateContentParameters,
    _userPromptId: string,
  ): Promise<GenerateContentResponse> {
    const messages = this.convertGeminiToProviderMessages(request.contents);
    const response = await this.provider.generateContent(messages, {
      temperature: request.config?.temperature,
      maxTokens: request.config?.maxOutputTokens,
    });

    return this.convertProviderToGeminiResponse(response);
  }

  async *generateContentStream(
    request: GenerateContentParameters,
    _userPromptId: string,
  ): AsyncGenerator<GenerateContentResponse> {
    const messages = this.convertGeminiToProviderMessages(request.contents);
    const stream = this.provider.generateContentStream(messages, {
      temperature: request.config?.temperature,
      maxTokens: request.config?.maxOutputTokens,
    });

    for await (const chunk of stream) {
      if (chunk.content) {
        yield {
          candidates: [
            {
              content: {
                role: 'model',
                parts: [{ text: chunk.content }],
              },
              finishReason: chunk.finishReason as never,
              index: 0,
            },
          ],
        } as GenerateContentResponse;
      }
    }
  }

  async countTokens(request: CountTokensParameters): Promise<CountTokensResponse> {
    const messages = this.convertGeminiToProviderMessages(request.contents);
    const count = await this.provider.countTokens(messages);

    return {
      totalTokens: count,
    } as CountTokensResponse;
  }

  async embedContent(_request: EmbedContentParameters): Promise<EmbedContentResponse> {
    throw new Error('Embedding is not supported for external providers');
  }
}
