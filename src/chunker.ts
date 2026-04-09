import { TokenCounter } from "./tokenizer";

export enum ChunkStrategy {
    FIXED = "fixed",
    SENTENCE = "sentence",
    PARAGRAPH = "paragraph",
    SEMANTIC = "semantic",
    CODE = "code",
}

export interface Chunk {
    text: string;
    index: number;
    tokenCount: number;
    metadata?: Record<string, any>;
}

export class DocumentChunker {
    private _counter: TokenCounter;
    public defaultModel: string;

    private static _SENTENCE_SPLIT = /(?<=[.!?])\s+/;
    private static _PARAGRAPH_SPLIT = /\n\s*\n/;
    private static _HEADING_SPLIT = /^(#{1,6}\s)/m;
    private static _FUNC_DEF = /^(?:def |class |async def |function |const |let |var )/m;

    constructor(defaultModel: string = "gpt-4o") {
        this._counter = new TokenCounter(defaultModel);
        this.defaultModel = defaultModel;
    }

    public chunk(
        text: string,
        options?: {
            strategy?: ChunkStrategy;
            maxTokens?: number;
            overlapTokens?: number;
            model?: string;
        }
    ): Chunk[] {
        if (!text || !text.trim()) {
            return [];
        }

        const {
            strategy = ChunkStrategy.PARAGRAPH,
            maxTokens = 500,
            overlapTokens = 50,
            model = this.defaultModel,
        } = options || {};

        const segments = this._splitByStrategy(text, strategy);
        return this._assembleChunks(segments, maxTokens, overlapTokens, model);
    }

    public chunkCode(
        code: string,
        options?: {
            language?: string;
            maxTokens?: number;
        }
    ): Chunk[] {
        const { language = "typescript", maxTokens = 500 } = options || {};
        const blocks = this._splitCodeBlocks(code);
        return this._assembleChunks(blocks, maxTokens, 0);
    }

    public chunkMarkdown(
        md: string,
        options?: {
            maxTokens?: number;
            overlapTokens?: number;
        }
    ): Chunk[] {
        const { maxTokens = 500, overlapTokens = 50 } = options || {};
        const sections = this._splitMarkdownSections(md);
        return this._assembleChunks(sections, maxTokens, overlapTokens);
    }

    public mergeSmallChunks(chunks: Chunk[], minTokens: number = 100): Chunk[] {
        if (!chunks.length) return [];

        const merged: Chunk[] = [];
        let bufferText = chunks[0].text;
        let bufferTokens = chunks[0].tokenCount;

        for (let i = 1; i < chunks.length; i++) {
            const chunk = chunks[i];
            if (bufferTokens < minTokens) {
                bufferText += "\n\n" + chunk.text;
                bufferTokens += chunk.tokenCount;
            } else {
                merged.push({
                    text: bufferText,
                    index: merged.length,
                    tokenCount: bufferTokens,
                });
                bufferText = chunk.text;
                bufferTokens = chunk.tokenCount;
            }
        }

        merged.push({
            text: bufferText,
            index: merged.length,
            tokenCount: bufferTokens,
        });

        return merged;
    }

    private _splitByStrategy(text: string, strategy: ChunkStrategy): string[] {
        switch (strategy) {
            case ChunkStrategy.FIXED: return this._splitFixed(text);
            case ChunkStrategy.SENTENCE: return this._splitSentences(text);
            case ChunkStrategy.PARAGRAPH: return this._splitParagraphs(text);
            case ChunkStrategy.SEMANTIC: return this._splitMarkdownSections(text);
            case ChunkStrategy.CODE: return this._splitCodeBlocks(text);
            default: return this._splitParagraphs(text);
        }
    }

    private _splitFixed(text: string, chars: number = 1000): string[] {
        const chunks: string[] = [];
        for (let i = 0; i < text.length; i += chars) {
            chunks.push(text.slice(i, i + chars));
        }
        return chunks;
    }

    private _splitSentences(text: string): string[] {
        // Use regex split and filter out empty strings
        return text.split(DocumentChunker._SENTENCE_SPLIT).map(p => p.trim()).filter(p => p.length > 0);
    }

    private _splitParagraphs(text: string): string[] {
        return text.split(DocumentChunker._PARAGRAPH_SPLIT).map(p => p.trim()).filter(p => p.length > 0);
    }

    private _splitMarkdownSections(text: string): string[] {
        const lines = text.split("\n");
        const sections: string[] = [];
        let current: string[] = [];

        for (const line of lines) {
            if (DocumentChunker._HEADING_SPLIT.test(line) && current.length > 0) {
                sections.push(current.join("\n"));
                current = [];
            }
            current.push(line);
        }

        if (current.length > 0) {
            sections.push(current.join("\n"));
        }

        return sections.map(s => s.trim()).filter(s => s.length > 0);
    }

    private _splitCodeBlocks(code: string): string[] {
        const lines = code.split("\n");
        const blocks: string[] = [];
        let current: string[] = [];

        for (const line of lines) {
            if (DocumentChunker._FUNC_DEF.test(line) && current.length > 0) {
                blocks.push(current.join("\n"));
                current = [];
            }
            current.push(line);
        }

        if (current.length > 0) {
            blocks.push(current.join("\n"));
        }

        return blocks.filter(b => b.trim().length > 0);
    }

    private _assembleChunks(
        segments: string[],
        maxTokens: number,
        overlapTokens: number,
        model?: string
    ): Chunk[] {
        const chunks: Chunk[] = [];
        let buffer: string[] = [];
        let bufferTokens = 0;

        for (const segment of segments) {
            const segTokens = this._counter.count(segment, model);

            if (segTokens > maxTokens) {
                if (buffer.length > 0) {
                    const text = buffer.join("\n\n");
                    chunks.push({
                        text,
                        index: chunks.length,
                        tokenCount: bufferTokens,
                    });
                    buffer = [];
                    bufferTokens = 0;
                }

                const subChunks = this._forceSplit(segment, maxTokens, model);
                for (const sc of subChunks) {
                    chunks.push({
                        text: sc,
                        index: chunks.length,
                        tokenCount: this._counter.count(sc, model),
                    });
                }
                continue;
            }

            if (bufferTokens + segTokens > maxTokens) {
                const text = buffer.join("\n\n");
                chunks.push({
                    text,
                    index: chunks.length,
                    tokenCount: bufferTokens,
                });

                if (overlapTokens > 0 && buffer.length > 0) {
                    const overlapText = this._getOverlap(text, overlapTokens, model);
                    buffer = [overlapText];
                    bufferTokens = this._counter.count(overlapText, model);
                } else {
                    buffer = [];
                    bufferTokens = 0;
                }
            }

            buffer.push(segment);
            bufferTokens += segTokens;
        }

        if (buffer.length > 0) {
            const text = buffer.join("\n\n");
            chunks.push({
                text,
                index: chunks.length,
                tokenCount: bufferTokens,
            });
        }

        return chunks;
    }

    private _forceSplit(text: string, maxTokens: number, model?: string): string[] {
        const sentences = this._splitSentences(text);
        if (sentences.length > 1) {
            return sentences.filter(s => s.trim().length > 0);
        }

        const avgChars = Math.floor(maxTokens * 4);
        return this._splitFixed(text, avgChars);
    }

    private _getOverlap(text: string, overlapTokens: number, model?: string): string[] | any {
        const words = text.split(/\s+/);
        let overlapText = "";
        
        for (let i = words.length - 1; i >= 0; i--) {
            const word = words[i];
            const candidate = overlapText ? word + " " + overlapText : word;
            if (this._counter.count(candidate, model) > overlapTokens) {
                break;
            }
            overlapText = candidate;
        }
        
        return overlapText.trim();
    }
}
