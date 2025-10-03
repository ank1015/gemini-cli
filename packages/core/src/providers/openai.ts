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

interface OpenAIMessage {
  role: 'user' | 'assistant' | 'system';
  content: string;
}

interface OpenAIResponse {
  id: string;
  object: string;
  created: number;
  model: string;
  choices: Array<{
    index: number;
    message: {
      role: string;
      content: string;
    };
    finish_reason: string;
  }>;
  usage: {
    prompt_tokens: number;
    completion_tokens: number;
    total_tokens: number;
  };
}

interface OpenAIStreamChunk {
  id: string;
  object: string;
  created: number;
  model: string;
  choices: Array<{
    index: number;
    delta: {
      role?: string;
      content?: string;
    };
    finish_reason: string | null;
  }>;
}

export class OpenAIProvider implements Provider {
  readonly type = ProviderType.OPENAI;
  private apiKey: string;
  private baseUrl: string;
  private model: string;

  constructor(config: ProviderConfig) {
    if (!config.apiKey) {
      throw new Error('OpenAI API key is required');
    }
    this.apiKey = config.apiKey;
    this.baseUrl = (config.baseUrl as string) || 'https://api.openai.com/v1';
    this.model = config.model || 'gpt-4o';
  }

  private convertMessages(messages: ProviderMessage[]): OpenAIMessage[] {
    return messages.map((msg) => ({
      role: msg.role === 'assistant' ? 'assistant' : msg.role,
      content: typeof msg.content === 'string' ? msg.content : this.flattenContent(msg.content),
    }));
  }

  private flattenContent(content: Array<{ type: string; text?: string; data?: unknown }>): string {
    return content
      .map((c) => {
        if (c.type === 'text' && c.text) {
          return c.text;
        }
        return '';
      })
      .filter(Boolean)
      .join('\n');
  }

  async generateContent(
    messages: ProviderMessage[],
    config?: Partial<ProviderConfig>,
  ): Promise<ProviderResponse> {
    const openaiMessages = this.convertMessages(messages);
    const model = (config?.model as string) || this.model;

    const response = await fetch(`${this.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${this.apiKey}`,
      },
      body: JSON.stringify({
        model,
        messages: openaiMessages,
        temperature: config?.temperature ?? 0.7,
        max_tokens: config?.maxTokens,
      }),
    });

    if (!response.ok) {
      const error = await response.text();
      throw new Error(`OpenAI API error: ${response.status} - ${error}`);
    }

    const data: OpenAIResponse = await response.json();
    const choice = data.choices[0];

    return {
      content: choice?.message?.content || '',
      finishReason: choice?.finish_reason,
      usage: {
        promptTokens: data.usage.prompt_tokens,
        completionTokens: data.usage.completion_tokens,
        totalTokens: data.usage.total_tokens,
      },
    };
  }

  async *generateContentStream(
    messages: ProviderMessage[],
    config?: Partial<ProviderConfig>,
  ): AsyncGenerator<ProviderStreamChunk> {
    const openaiMessages = this.convertMessages(messages);
    const model = (config?.model as string) || this.model;

    const response = await fetch(`${this.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${this.apiKey}`,
      },
      body: JSON.stringify({
        model,
        messages: openaiMessages,
        temperature: config?.temperature ?? 0.7,
        max_tokens: config?.maxTokens,
        stream: true,
      }),
    });

    if (!response.ok) {
      const error = await response.text();
      throw new Error(`OpenAI API error: ${response.status} - ${error}`);
    }

    const reader = response.body?.getReader();
    if (!reader) {
      throw new Error('Failed to get response reader');
    }

    const decoder = new TextDecoder();
    let buffer = '';

    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';

        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed || trimmed === 'data: [DONE]') continue;
          if (!trimmed.startsWith('data: ')) continue;

          try {
            const json = trimmed.slice(6);
            const chunk: OpenAIStreamChunk = JSON.parse(json);
            const delta = chunk.choices[0]?.delta;
            const finishReason = chunk.choices[0]?.finish_reason;

            if (delta?.content) {
              yield {
                content: delta.content,
                finishReason: finishReason || undefined,
                done: !!finishReason,
              };
            }

            if (finishReason) {
              yield {
                content: '',
                finishReason,
                done: true,
              };
              return;
            }
          } catch (e) {
            console.error('Error parsing OpenAI stream chunk:', e);
          }
        }
      }
    } finally {
      reader.releaseLock();
    }
  }

  async countTokens(messages: ProviderMessage[]): Promise<number> {
    // Rough estimation: 1 token ≈ 4 characters
    const text = messages
      .map((m) => (typeof m.content === 'string' ? m.content : this.flattenContent(m.content)))
      .join(' ');
    return Math.ceil(text.length / 4);
  }

  getModelInfo() {
    const modelInfo: Record<string, { maxTokens: number }> = {
      'gpt-4o': { maxTokens: 128000 },
      'gpt-4o-mini': { maxTokens: 128000 },
      'gpt-4-turbo': { maxTokens: 128000 },
      'gpt-4': { maxTokens: 8192 },
      'gpt-3.5-turbo': { maxTokens: 16385 },
    };

    const info = modelInfo[this.model] || { maxTokens: 8192 };

    return {
      name: this.model,
      maxTokens: info.maxTokens,
      supportsStreaming: true,
    };
  }
}
