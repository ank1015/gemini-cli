/**
 * @license
 * Copyright 2025 Google LLC
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * Provider types supported by the system
 */
export enum ProviderType {
  GEMINI = 'gemini',
  OPENAI = 'openai',
  ANTHROPIC = 'anthropic',
}

/**
 * Common message format across all providers
 */
export interface ProviderMessage {
  role: 'user' | 'assistant' | 'system';
  content: string | ProviderMessageContent[];
}

export interface ProviderMessageContent {
  type: 'text' | 'image' | 'function_call' | 'function_response';
  text?: string;
  data?: unknown;
}

/**
 * Configuration for each provider
 */
export interface ProviderConfig {
  type: ProviderType;
  apiKey?: string;
  model?: string;
  temperature?: number;
  maxTokens?: number;
  [key: string]: unknown;
}

/**
 * Response from provider
 */
export interface ProviderResponse {
  content: string;
  finishReason?: string;
  usage?: {
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
  };
}

/**
 * Streaming response chunk
 */
export interface ProviderStreamChunk {
  content: string;
  finishReason?: string;
  done: boolean;
}

/**
 * Base provider interface that all providers must implement
 */
export interface Provider {
  readonly type: ProviderType;

  /**
   * Generate content from messages
   */
  generateContent(
    messages: ProviderMessage[],
    config?: Partial<ProviderConfig>,
  ): Promise<ProviderResponse>;

  /**
   * Generate streaming content
   */
  generateContentStream(
    messages: ProviderMessage[],
    config?: Partial<ProviderConfig>,
  ): AsyncGenerator<ProviderStreamChunk>;

  /**
   * Count tokens for messages
   */
  countTokens(messages: ProviderMessage[]): Promise<number>;

  /**
   * Get model information
   */
  getModelInfo(): {
    name: string;
    maxTokens: number;
    supportsStreaming: boolean;
  };
}
