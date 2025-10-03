# Multi-Provider Support

This document describes how to use the Gemini CLI with multiple AI model providers including OpenAI and Anthropic, in addition to the default Gemini models.

## Overview

The Gemini CLI now supports three major AI providers:
- **Gemini** (Google) - Default provider
- **OpenAI** (GPT models)
- **Anthropic** (Claude models)

## Configuration

### Environment Variables

Set the appropriate API key for the provider you want to use:

#### OpenAI
```bash
export OPENAI_API_KEY="your-openai-api-key"
# Optional: Custom base URL
export OPENAI_BASE_URL="https://api.openai.com/v1"
```

#### Anthropic
```bash
export ANTHROPIC_API_KEY="your-anthropic-api-key"
# Optional: Custom base URL
export ANTHROPIC_BASE_URL="https://api.anthropic.com"
# Optional: API version
export ANTHROPIC_API_VERSION="2023-06-01"
```

#### Gemini (existing)
```bash
export GEMINI_API_KEY="your-gemini-api-key"
# Or use Google Cloud credentials
export GOOGLE_API_KEY="your-google-api-key"
export GOOGLE_CLOUD_PROJECT="your-project-id"
export GOOGLE_CLOUD_LOCATION="your-location"
```

## Usage

### Using OpenAI Models

The CLI automatically detects the provider based on the model name. To use OpenAI models:

```bash
# Use GPT-4o
gemini-cli --model gpt-4o "Your prompt here"

# Use GPT-4 Turbo
gemini-cli --model gpt-4-turbo "Your prompt here"

# Use GPT-3.5 Turbo
gemini-cli --model gpt-3.5-turbo "Your prompt here"

# Use GPT-4o Mini
gemini-cli --model gpt-4o-mini "Your prompt here"
```

### Using Anthropic Models

To use Claude models:

```bash
# Use Claude 3.5 Sonnet (latest)
gemini-cli --model claude-3-5-sonnet-20241022 "Your prompt here"

# Use Claude 3.5 Haiku
gemini-cli --model claude-3-5-haiku-20241022 "Your prompt here"

# Use Claude 3 Opus
gemini-cli --model claude-3-opus-20240229 "Your prompt here"

# Use Claude 3 Sonnet
gemini-cli --model claude-3-sonnet-20240229 "Your prompt here"

# Use Claude 3 Haiku
gemini-cli --model claude-3-haiku-20240307 "Your prompt here"
```

### Using Gemini Models (Default)

Gemini models continue to work as before:

```bash
# Use Gemini 2.5 Pro (default)
gemini-cli "Your prompt here"

# Use Gemini 2.5 Flash
gemini-cli --model gemini-2.5-flash "Your prompt here"

# Use Gemini 2.5 Flash Lite
gemini-cli --model gemini-2.5-flash-lite "Your prompt here"
```

## Supported Models

### OpenAI Models
- `gpt-4o` - GPT-4 Optimized (128K context)
- `gpt-4o-mini` - GPT-4 Optimized Mini (128K context)
- `gpt-4-turbo` - GPT-4 Turbo (128K context)
- `gpt-4` - GPT-4 (8K context)
- `gpt-3.5-turbo` - GPT-3.5 Turbo (16K context)

### Anthropic Models
- `claude-3-5-sonnet-20241022` - Claude 3.5 Sonnet (200K context)
- `claude-3-5-haiku-20241022` - Claude 3.5 Haiku (200K context)
- `claude-3-opus-20240229` - Claude 3 Opus (200K context)
- `claude-3-sonnet-20240229` - Claude 3 Sonnet (200K context)
- `claude-3-haiku-20240307` - Claude 3 Haiku (200K context)

### Gemini Models
- `gemini-2.5-pro` - Gemini 2.5 Pro (1M context)
- `gemini-2.5-flash` - Gemini 2.5 Flash (1M context)
- `gemini-2.5-flash-lite` - Gemini 2.5 Flash Lite (1M context)
- `gemini-2.0-flash` - Gemini 2.0 Flash (1M context)
- `gemini-1.5-pro` - Gemini 1.5 Pro (2M context)
- `gemini-1.5-flash` - Gemini 1.5 Flash (1M context)

## Provider Detection

The CLI automatically detects which provider to use based on the model name:
- Models starting with `gpt-` use OpenAI
- Models starting with `claude-` use Anthropic
- Models starting with `gemini-` use Gemini (default)

## Features

### Streaming Support
All providers support streaming responses for real-time output.

### Token Counting
Token counting is supported for all providers:
- OpenAI and Anthropic use estimation (1 token ≈ 4 characters)
- Gemini uses the native token counting API

### Error Handling
Provider-specific errors are properly handled and reported with clear error messages.

## Limitations

### OpenAI and Anthropic
- Embedding is not supported for external providers
- Some Gemini-specific features (like function calling) may have limited support
- Token limits vary by model and provider

### Provider-Specific Features
Some features may only be available with Gemini models:
- Advanced function calling
- Multimodal inputs (images, files)
- Gemini-specific configuration options

## Troubleshooting

### API Key Issues
If you encounter authentication errors:
1. Verify your API key is correct
2. Check that the environment variable is set: `echo $OPENAI_API_KEY` or `echo $ANTHROPIC_API_KEY`
3. Ensure your API key has the necessary permissions

### Model Not Found
If a model is not recognized:
1. Check the model name spelling
2. Verify the model is available in your account
3. Try using the full model identifier

### Rate Limiting
Different providers have different rate limits:
- Refer to your provider's documentation for rate limit details
- Consider implementing delays between requests if needed

## Examples

### Simple Text Generation
```bash
# OpenAI
export OPENAI_API_KEY="sk-..."
gemini-cli --model gpt-4o "Explain quantum computing in simple terms"

# Anthropic
export ANTHROPIC_API_KEY="sk-ant-..."
gemini-cli --model claude-3-5-sonnet-20241022 "Write a haiku about coding"

# Gemini
export GEMINI_API_KEY="..."
gemini-cli --model gemini-2.5-pro "What are the benefits of TypeScript?"
```

### Using with Configuration Files
You can specify the model in your configuration file:
```json
{
  "model": "gpt-4o",
  "temperature": 0.7
}
```

## Architecture

The multi-provider support is implemented through:
1. **Provider Interface** - Common interface for all providers
2. **Provider Implementations** - Separate implementations for Gemini, OpenAI, and Anthropic
3. **Provider Factory** - Automatic provider selection based on model name
4. **Content Generator** - Unified content generation interface
5. **Message Translation** - Automatic conversion between provider-specific formats

## Contributing

When adding support for new providers:
1. Implement the `Provider` interface in `packages/core/src/providers/`
2. Add the provider type to `ProviderType` enum
3. Update the `ProviderFactory` to detect and create the new provider
4. Add provider-specific models to `packages/core/src/config/models.ts`
5. Update this documentation

## License

Copyright 2025 Google LLC
SPDX-License-Identifier: Apache-2.0
