import { ModelRegistry } from "./models";
import { TokenCounter } from "./tokenizer";

export interface Cost {
    usd: number;
    tokens: number;
    model: string;
}

export interface ConversationCost {
    totalUsd: number;
    inputUsd: number;
    outputUsd: number;
    inputTokens: number;
    outputTokens: number;
    model: string;
}

export interface BulkCostAnalysis {
    totalUsd: number;
    totalTokens: number;
    model: string;
    numDocuments: number;
}

export class CostCalculator {
    public defaultModel: string;
    public counter: TokenCounter;

    constructor(defaultModel: string = "gpt-4o") {
        this.defaultModel = defaultModel;
        this.counter = new TokenCounter(defaultModel);
    }

    public estimatePrompt(tokensOrText: string | number, model?: string): Cost {
        const m = model || this.defaultModel;
        const info = ModelRegistry.get(m);
        
        let tokens: number;
        if (typeof tokensOrText === "string") {
            tokens = this.counter.count(tokensOrText, m);
        } else {
            tokens = tokensOrText;
        }

        const usd = (tokens / 1000) * info.inputCostPer1k;
        return { usd, tokens, model: m };
    }

    public estimateCompletion(tokensOrText: string | number, model?: string): Cost {
        const m = model || this.defaultModel;
        const info = ModelRegistry.get(m);
        
        let tokens: number;
        if (typeof tokensOrText === "string") {
            tokens = this.counter.count(tokensOrText, m);
        } else {
            tokens = tokensOrText;
        }

        const usd = (tokens / 1000) * info.outputCostPer1k;
        return { usd, tokens, model: m };
    }

    public estimateConversation(
        messages: Array<Record<string, string>>, 
        options?: { model?: string; assumedOutputTokens?: number }
    ): ConversationCost {
        const { model = this.defaultModel, assumedOutputTokens = 500 } = options || {};
        const inputTokens = this.counter.countMessages(messages, model);

        const inputCost = this.estimatePrompt(inputTokens, model).usd;
        const outputCost = this.estimateCompletion(assumedOutputTokens, model).usd;

        return {
            totalUsd: inputCost + outputCost,
            inputUsd: inputCost,
            outputUsd: outputCost,
            inputTokens,
            outputTokens: assumedOutputTokens,
            model
        };
    }

    public bulkEstimate(documents: string[], model?: string): BulkCostAnalysis {
        const m = model || this.defaultModel;
        let totalTokens = 0;
        for (const doc of documents) {
            totalTokens += this.counter.count(doc, m);
        }

        const totalUsd = this.estimatePrompt(totalTokens, m).usd;

        return {
            totalUsd,
            totalTokens,
            model: m,
            numDocuments: documents.length
        };
    }

    public compareModels(texts: string[], models: string[]): Record<string, BulkCostAnalysis> {
        const results: Record<string, BulkCostAnalysis> = {};
        for (const m of models) {
            results[m] = this.bulkEstimate(texts, m);
        }
        return results;
    }
}
