import { TokenCounter } from "./tokenizer";

export enum Priority {
    CRITICAL = 0,
    HIGH = 1,
    MEDIUM = 2,
    LOW = 3,
    OPTIONAL = 4,
}

export interface ContextBlock {
    content: string;
    priority: Priority;
    label: string;
    tokenCount: number;
    metadata: Record<string, any>;
    included: boolean;
}

export class ContextWindow {
    public defaultModel: string;
    private _counter: TokenCounter;
    private _blocks: ContextBlock[] = [];

    constructor(defaultModel: string = "gpt-4o") {
        this.defaultModel = defaultModel;
        this._counter = new TokenCounter(defaultModel);
    }

    public addBlock(
        content: string,
        priority: Priority = Priority.MEDIUM,
        label: string = "",
        metadata: Record<string, any> = {}
    ): ContextBlock {
        const tokenCount = this._counter.count(content);
        const block: ContextBlock = {
            content,
            priority,
            label: label || `block_${this._blocks.length}`,
            tokenCount,
            metadata,
            included: false,
        };
        this._blocks.push(block);
        return block;
    }

    public assemble(options?: { maxTokens?: number; separator?: string }): string {
        const { maxTokens = 4096, separator = "\n\n---\n\n" } = options || {};
        const sepTokens = this._counter.count(separator);

        // Sort by priority ascending
        const sortedBlocks = [...this._blocks].sort((a, b) => a.priority - b.priority);

        const includedTexts: string[] = [];
        let usedTokens = 0;

        for (const block of sortedBlocks) {
            const cost = block.tokenCount + (includedTexts.length > 0 ? sepTokens : 0);
            if (usedTokens + cost <= maxTokens) {
                block.included = true;
                includedTexts.push(block.content);
                usedTokens += cost;
            } else {
                block.included = false;
            }
        }

        return includedTexts.join(separator);
    }

    public usage(): Record<string, any> {
        let total = 0;
        let included = 0;
        
        for (const b of this._blocks) {
            total += b.tokenCount;
            if (b.included) included += b.tokenCount;
        }

        const excluded = total - included;

        return {
            totalTokens: total,
            includedTokens: included,
            excludedTokens: excluded,
            numBlocks: this._blocks.length,
            numIncluded: this._blocks.filter(b => b.included).length,
            numExcluded: this._blocks.filter(b => !b.included).length,
            blocks: this._blocks.map(b => ({
                label: b.label,
                priority: Priority[b.priority],
                tokens: b.tokenCount,
                included: b.included,
            })),
        };
    }

    public clear(): void {
        this._blocks = [];
    }
}

export class ConversationManager {
    public defaultModel: string;
    private _counter: TokenCounter;
    private _messages: Array<Record<string, any>> = [];

    constructor(defaultModel: string = "gpt-4o") {
        this.defaultModel = defaultModel;
        this._counter = new TokenCounter(defaultModel);
    }

    public addMessage(role: string, content: string, metadata?: Record<string, any>): void {
        this._messages.push({
            role,
            content,
            tokens: this._counter.count(content),
            timestamp: new Date().toISOString(),
            ...(metadata || {}),
        });
    }

    public getContext(options?: { maxTokens?: number; preserveSystem?: boolean }): Array<Record<string, string>> {
        const { maxTokens = 4096, preserveSystem = true } = options || {};

        const systemMsgs = this._messages.filter(m => m.role === "system");
        const otherMsgs = this._messages.filter(m => m.role !== "system");

        let budget = maxTokens;
        const result: Array<Record<string, string>> = [];

        if (preserveSystem && systemMsgs.length > 0) {
            for (const sm of systemMsgs) {
                budget -= sm.tokens;
                result.push({ role: sm.role, content: sm.content });
            }
        }

        const selected: Array<Record<string, string>> = [];
        // Traverse backwards
        for (let i = otherMsgs.length - 1; i >= 0; i--) {
            const msg = otherMsgs[i];
            if (budget - msg.tokens >= 0) {
                budget -= msg.tokens;
                selected.push({ role: msg.role, content: msg.content });
            } else {
                break;
            }
        }

        selected.reverse();
        result.push(...selected);

        return result;
    }

    public clear(): void {
        this._messages = [];
    }
}
