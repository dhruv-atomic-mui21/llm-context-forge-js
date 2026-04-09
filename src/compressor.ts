import { TokenCounter } from "./tokenizer";

export enum CompressionStrategy {
    EXTRACTIVE = "extractive",
    TRUNCATE = "truncate",
    MIDDLE_OUT = "middle_out",
    MAP_REDUCE = "map_reduce",
}

export interface CompressionResult {
    text: string;
    originalTokens: number;
    compressedTokens: number;
    strategy: string;
    ratio: number;
    savingsPct: number;
}

export class ContextCompressor {
    public defaultModel: string;
    private _counter: TokenCounter;

    private static _SENTENCE_SPLIT = /(?<=[.!?])\s+/;

    constructor(defaultModel: string = "gpt-4o") {
        this.defaultModel = defaultModel;
        this._counter = new TokenCounter(defaultModel);
    }

    public compress(
        text: string,
        options?: {
            targetTokens?: number;
            strategy?: CompressionStrategy;
            model?: string;
        }
    ): CompressionResult {
        const { targetTokens = 500, strategy = CompressionStrategy.EXTRACTIVE, model = this.defaultModel } = options || {};

        const originalTokens = this._counter.count(text, model);

        if (originalTokens <= targetTokens) {
            return this._buildResult(text, originalTokens, originalTokens, strategy);
        }

        let resultText = "";

        switch (strategy) {
            case CompressionStrategy.EXTRACTIVE:
                resultText = this._compressExtractive(text, targetTokens, model);
                break;
            case CompressionStrategy.TRUNCATE:
                resultText = this._compressTruncate(text, targetTokens, model);
                break;
            case CompressionStrategy.MIDDLE_OUT:
                resultText = this.middleOut(text, targetTokens, model);
                break;
            case CompressionStrategy.MAP_REDUCE:
                resultText = this._compressMapReduce(text, targetTokens, model);
                break;
            default:
                resultText = this._compressExtractive(text, targetTokens, model);
        }

        const compressedTokens = this._counter.count(resultText, model);
        return this._buildResult(resultText, originalTokens, compressedTokens, strategy);
    }

    public middleOut(text: string, maxTokens: number, model?: string): string {
        model = model || this.defaultModel;

        if (this._counter.count(text, model) <= maxTokens) return text;

        const marker = "\n\n[... middle content removed for brevity ...]\n\n";
        const markerTokens = this._counter.count(marker, model);
        const available = maxTokens - markerTokens;

        const startBudget = Math.floor(available * 0.6);
        const endBudget = available - startBudget;

        const startText = this._counter.truncateToFit(text, startBudget, { model, suffix: "" });
        const endText = this._getTail(text, endBudget, model);

        return startText + marker + endText;
    }

    private _compressExtractive(text: string, targetTokens: number, model: string): string {
        const sentences = this._splitSentences(text);
        if (!sentences.length) return text.slice(0, targetTokens * 4);

        const scores = this._scoreSentences(sentences);
        const ranked = Array.from({ length: sentences.length }, (_, i) => i)
            .sort((a, b) => scores[b] - scores[a]);

        const selectedIndices: number[] = [];
        let tokenSum = 0;

        for (const idx of ranked) {
            const sTokens = this._counter.count(sentences[idx], model);
            if (tokenSum + sTokens <= targetTokens) {
                selectedIndices.push(idx);
                tokenSum += sTokens;
            }
        }

        selectedIndices.sort((a, b) => a - b);
        return selectedIndices.map(i => sentences[i]).join(" ");
    }

    private _compressTruncate(text: string, targetTokens: number, model: string): string {
        return this._counter.truncateToFit(text, targetTokens, { model });
    }

    private _compressMapReduce(text: string, targetTokens: number, model: string): string {
        const sentences = this._splitSentences(text);
        if (!sentences.length) return text.slice(0, targetTokens * 4);

        const chunkSize = 10;
        const chunks: string[][] = [];
        for (let i = 0; i < sentences.length; i += chunkSize) {
            chunks.push(sentences.slice(i, i + chunkSize));
        }

        const keyPerChunk = Math.max(1, Math.floor(targetTokens / (chunks.length * 20)));
        const summaries: string[] = [];

        for (const chunk of chunks) {
            const keySents = this._scoreAndSelect(chunk, Math.min(keyPerChunk, chunk.length));
            summaries.push(...keySents);
        }

        let result = summaries.join(" ");

        if (this._counter.count(result, model) > targetTokens) {
            result = this._counter.truncateToFit(result, targetTokens, { model });
        }

        return result;
    }

    private _splitSentences(text: string): string[] {
        return text.split(ContextCompressor._SENTENCE_SPLIT).map(s => s.trim()).filter(s => s.length > 0);
    }

    private _scoreSentences(sentences: string[]): number[] {
        const allWords: string[] = [];
        const sentenceWords: string[][] = [];

        for (const s of sentences) {
            const words = (s.toLowerCase().match(/\w+/g) || []);
            sentenceWords.push(words);
            allWords.push(...words);
        }

        const wordFreq: Record<string, number> = {};
        for (const w of allWords) {
            wordFreq[w] = (wordFreq[w] || 0) + 1;
        }

        const numSentences = sentences.length;
        const scores: number[] = [];

        for (let i = 0; i < sentenceWords.length; i++) {
            const words = sentenceWords[i];
            if (!words.length) {
                scores.push(0);
                continue;
            }

            const uniqueWords = Array.from(new Set(words));
            let tfScore = 0;
            for (const w of uniqueWords) {
                tfScore += 1.0 / (wordFreq[w] + 1);
            }

            let positionScore = 0.0;
            if (i === 0) positionScore = 2.0;
            else if (i === numSentences - 1) positionScore = 1.5;
            else if (i < numSentences * 0.2) positionScore = 1.0;

            const lengthFactor = Math.min(words.length / 10.0, 1.5);

            scores.push(tfScore + positionScore + lengthFactor);
        }

        return scores;
    }

    private _scoreAndSelect(sentences: string[], n: number): string[] {
        if (sentences.length <= n) return sentences;
        
        const scores = this._scoreSentences(sentences);
        const ranked = Array.from({ length: sentences.length }, (_, i) => i)
            .sort((a, b) => scores[b] - scores[a]);
            
        const topIndices = ranked.slice(0, n).sort((a, b) => a - b);
        return topIndices.map(i => sentences[i]);
    }

    private _getTail(text: string, maxTokens: number, model: string): string {
        const words = text.split(/\s+/);
        const tail: string[] = [];
        let tokenSum = 0;

        for (let i = words.length - 1; i >= 0; i--) {
            const word = words[i];
            const wTokens = this._counter.count(word, model);
            if (tokenSum + wTokens > maxTokens) break;
            tail.push(word);
            tokenSum += wTokens;
        }

        tail.reverse();
        return tail.join(" ");
    }

    private _buildResult(text: string, original: number, compressed: number, strategy: string): CompressionResult {
        const ratio = original === 0 ? 1.0 : compressed / original;
        return {
            text,
            originalTokens: original,
            compressedTokens: compressed,
            strategy,
            ratio,
            savingsPct: (1.0 - ratio) * 100
        };
    }
}
