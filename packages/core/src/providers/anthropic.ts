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

interface AnthropicMessage {
  role: 'user' | 'assistant';
  content: string;
}

interface AnthropicResponse {
  id: string;
  type: string;
  role: string;
  content: Array<{
    type: string;
    text: string;
  }>;
  model: string;
  stop_reason: string;
  usage: {
    input_tokens: number;
    output_tokens: number;
  };
}

interface AnthropicStreamEvent {
  type: string;
  message?: AnthropicResponse;
  delta?: {
    type: string;
    text?: string;
    stop_reason?: string;
  };
  content_block?: {
    type: string;
    text: string;
  };
  usage?: {
    input_tokens: number;
    output_tokens: number;
  };
}

export class AnthropicProvider implements Provider {
  readonly type = ProviderType.ANTHROPIC;
  private apiKey: string;
  private baseUrl: string;
  private model: string;
  private apiVersion: string;

  constructor(config: ProviderConfig) {
    if (!config.apiKey) {
      throw new Error('Anthropic API key is required');
    }
    this.apiKey = config.apiKey;
    this.baseUrl = (config.baseUrl as string) || 'https://api.anthropic.com';
    this.model = config.model || 'claude-3-5-sonnet-20241022';
    this.apiVersion = (config.apiVersion as string) || '2023-06-01';
  }

  private convertMessages(messages: ProviderMessage[]): {
    system?: string;
    messages: AnthropicMessage[];
  } {
    const systemMessages: string[] = [];
    const chatMessages: AnthropicMessage[] = [];

    for (const msg of messages) {
      if (msg.role === 'system') {
        const content = typeof msg.content === 'string' ? msg.content : this.flattenContent(msg.content);
        systemMessages.push(content);
      } else {
        chatMessages.push({
          role: msg.role === 'assistant' ? 'assistant' : 'user',
          content: typeof msg.content === 'string' ? msg.content : this.flattenContent(msg.content),
        });
      }
    }

    return {
      system: systemMessages.length > 0 ? systemMessages.join('\n\n') : undefined,
      messages: chatMessages,
    };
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
    const { system, messages: anthropicMessages } = this.convertMessages(messages);
    const model = (config?.model as string) || this.model;

    const requestBody: Record<string, unknown> = {
      model,
      messages: anthropicMessages,
      max_tokens: config?.maxTokens || 4096,
      temperature: config?.temperature ?? 0.7,
    };

    if (system) {
      requestBody.system = system;
    }

    const response = await fetch(`${this.baseUrl}/v1/messages`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': this.apiKey,
        'anthropic-version': this.apiVersion,
      },
      body: JSON.stringify(requestBody),
    });

    if (!response.ok) {
      const error = await response.text();
      throw new Error(`Anthropic API error: ${response.status} - ${error}`);
    }

    const data: AnthropicResponse = await response.json();
    const content = data.content[0]?.text || '';

    return {
      content,
      finishReason: data.stop_reason,
      usage: {
        promptTokens: data.usage.input_tokens,
        completionTokens: data.usage.output_tokens,
        totalTokens: data.usage.input_tokens + data.usage.output_tokens,
      },
    };
  }

  async *generateContentStream(
    messages: ProviderMessage[],
    config?: Partial<ProviderConfig>,
  ): AsyncGenerator<ProviderStreamChunk> {
    const { system, messages: anthropicMessages } = this.convertMessages(messages);
    const model = (config?.model as string) || this.model;

    const requestBody: Record<string, unknown> = {
      model,
      messages: anthropicMessages,
      max_tokens: config?.maxTokens || 4096,
      temperature: config?.temperature ?? 0.7,
      stream: true,
    };

    if (system) {
      requestBody.system = system;
    }

    const response = await fetch(`${this.baseUrl}/v1/messages`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': this.apiKey,
        'anthropic-version': this.apiVersion,
      },
      body: JSON.stringify(requestBody),
    });

    if (!response.ok) {
      const error = await response.text();
      throw new Error(`Anthropic API error: ${response.status} - ${error}`);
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
          if (!trimmed || !trimmed.startsWith('data: ')) continue;

          try {
            const json = trimmed.slice(6);
            const event: AnthropicStreamEvent = JSON.parse(json);

            if (event.type === 'content_block_delta' && event.delta?.text) {
              yield {
                content: event.delta.text,
                finishReason: event.delta.stop_reason,
                done: false,
              };
            } else if (event.type === 'message_delta' && event.delta?.stop_reason) {
              yield {
                content: '',
                finishReason: event.delta.stop_reason,
                done: true,
              };
              return;
            }
          } catch (e) {
            console.error('Error parsing Anthropic stream event:', e);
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
      'claude-3-5-sonnet-20241022': { maxTokens: 200000 },
      'claude-3-5-haiku-20241022': { maxTokens: 200000 },
      'claude-3-opus-20240229': { maxTokens: 200000 },
      'claude-3-sonnet-20240229': { maxTokens: 200000 },
      'claude-3-haiku-20240307': { maxTokens: 200000 },
    };

    const info = modelInfo[this.model] || { maxTokens: 200000 };

    return {
      name: this.model,
      maxTokens: info.maxTokens,
      supportsStreaming: true,
    };
  }
}
