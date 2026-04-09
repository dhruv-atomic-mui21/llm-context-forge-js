/**
 * Model Registry and Metadata definitions.
 */

export enum TokenizerBackend {
    OPENAI = "openai",
    ANTHROPIC = "anthropic",
    GOOGLE = "google",
    LLAMA = "llama",
    HUGGINGFACE = "huggingface",
    MISTRAL = "mistral",
    ESTIMATE = "estimate",
}

export interface ModelInfo {
    name: string;
    backend: TokenizerBackend;
    contextWindow: number;
    encodingName?: string;
    inputCostPer1k: number;
    outputCostPer1k: number;
    tokensPerMessage: number;
    tokensPerName: number;
}

export class ModelRegistry {
    /**
     * Registry of known LLM models and their properties.
     */
    private static _MODELS: Record<string, ModelInfo> = {
        // OpenAI
        "gpt-4": { name: "gpt-4", backend: TokenizerBackend.OPENAI, contextWindow: 8192, encodingName: "cl100k_base", inputCostPer1k: 0.03, outputCostPer1k: 0.06, tokensPerMessage: 3, tokensPerName: 1 },
        "gpt-4-turbo": { name: "gpt-4-turbo", backend: TokenizerBackend.OPENAI, contextWindow: 128000, encodingName: "cl100k_base", inputCostPer1k: 0.01, outputCostPer1k: 0.03, tokensPerMessage: 3, tokensPerName: 1 },
        "gpt-4o": { name: "gpt-4o", backend: TokenizerBackend.OPENAI, contextWindow: 128000, encodingName: "o200k_base", inputCostPer1k: 0.005, outputCostPer1k: 0.015, tokensPerMessage: 3, tokensPerName: 1 },
        "gpt-4o-mini": { name: "gpt-4o-mini", backend: TokenizerBackend.OPENAI, contextWindow: 128000, encodingName: "o200k_base", inputCostPer1k: 0.00015, outputCostPer1k: 0.0006, tokensPerMessage: 3, tokensPerName: 1 },
        "gpt-3.5-turbo": { name: "gpt-3.5-turbo", backend: TokenizerBackend.OPENAI, contextWindow: 16385, encodingName: "cl100k_base", inputCostPer1k: 0.0005, outputCostPer1k: 0.0015, tokensPerMessage: 3, tokensPerName: 1 },
        
        // Anthropic
        "claude-3-opus": { name: "claude-3-opus", backend: TokenizerBackend.ANTHROPIC, contextWindow: 200000, inputCostPer1k: 0.015, outputCostPer1k: 0.075, tokensPerMessage: 3, tokensPerName: 1 },
        "claude-3.5-sonnet": { name: "claude-3.5-sonnet", backend: TokenizerBackend.ANTHROPIC, contextWindow: 200000, inputCostPer1k: 0.003, outputCostPer1k: 0.015, tokensPerMessage: 3, tokensPerName: 1 },
        "claude-3-haiku": { name: "claude-3-haiku", backend: TokenizerBackend.ANTHROPIC, contextWindow: 200000, inputCostPer1k: 0.00025, outputCostPer1k: 0.00125, tokensPerMessage: 3, tokensPerName: 1 },
        
        // Google
        "gemini-pro": { name: "gemini-pro", backend: TokenizerBackend.GOOGLE, contextWindow: 2000000, inputCostPer1k: 0.0035, outputCostPer1k: 0.0105, tokensPerMessage: 3, tokensPerName: 1 },
        "gemini-flash": { name: "gemini-flash", backend: TokenizerBackend.GOOGLE, contextWindow: 1000000, inputCostPer1k: 0.000075, outputCostPer1k: 0.0003, tokensPerMessage: 3, tokensPerName: 1 },
        
        // Llama
        "llama-3-8b": { name: "llama-3-8b", backend: TokenizerBackend.HUGGINGFACE, contextWindow: 8192, encodingName: "meta-llama/Meta-Llama-3-8B", inputCostPer1k: 0.00005, outputCostPer1k: 0.00005, tokensPerMessage: 3, tokensPerName: 1 },
        "llama-3-70b": { name: "llama-3-70b", backend: TokenizerBackend.HUGGINGFACE, contextWindow: 8192, encodingName: "meta-llama/Meta-Llama-3-70B", inputCostPer1k: 0.00054, outputCostPer1k: 0.00054, tokensPerMessage: 3, tokensPerName: 1 },
        "llama-3.1-405b": { name: "llama-3.1-405b", backend: TokenizerBackend.HUGGINGFACE, contextWindow: 128000, encodingName: "meta-llama/Meta-Llama-3.1-405B", inputCostPer1k: 0.002, outputCostPer1k: 0.002, tokensPerMessage: 3, tokensPerName: 1 },
        
        // Mistral
        "mistral-large": { name: "mistral-large", backend: TokenizerBackend.MISTRAL, contextWindow: 128000, inputCostPer1k: 0.003, outputCostPer1k: 0.009, tokensPerMessage: 3, tokensPerName: 1 },
        
        // Cohere
        "command-r-plus": { name: "command-r-plus", backend: TokenizerBackend.HUGGINGFACE, contextWindow: 128000, encodingName: "CohereForAI/c4ai-command-r-plus", inputCostPer1k: 0.0025, outputCostPer1k: 0.010, tokensPerMessage: 3, tokensPerName: 1 },
    };

    /**
     * Look up a model by name (case-insensitive, prefix-match).
     */
    static get(model: string): ModelInfo {
        const key = model.toLowerCase().trim();
        if (this._MODELS[key]) {
            return this._MODELS[key];
        }

        // Prefix match (e.g. "gpt-4o-2024-08-06" -> "gpt-4o")
        // Sort keys by length descending to match longest prefix first
        const sortedKeys = Object.keys(this._MODELS).sort((a, b) => b.length - a.length);
        for (const name of sortedKeys) {
            if (key.startsWith(name)) {
                return this._MODELS[name];
            }
        }

        // Fallback
        return {
            name: model,
            backend: TokenizerBackend.ESTIMATE,
            contextWindow: 4096,
            inputCostPer1k: 0,
            outputCostPer1k: 0,
            tokensPerMessage: 3,
            tokensPerName: 1
        };
    }

    /**
     * Return all registered model names.
     */
    static listModels(): string[] {
        return Object.keys(this._MODELS);
    }

    /**
     * Register a custom model.
     */
    static register(info: ModelInfo): void {
        this._MODELS[info.name.toLowerCase().trim()] = info;
    }
}
