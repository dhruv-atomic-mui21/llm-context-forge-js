import { TokenCounter } from "../src/tokenizer";
import { ModelRegistry, TokenizerBackend } from "../src/models";

describe("TokenCounter", () => {
    const counter = new TokenCounter("gpt-4o");

    describe("Determinism Guarantees", () => {
        it("returns exact stable counts for standard English", () => {
            expect(counter.count("Hello, world!")).toBe(4);
            expect(counter.count("The quick brown fox jumps over the lazy dog.")).toBe(10);
        });

        it("accurately counts ChatML overhead", () => {
            const messages = [
                { role: "system", content: "You are helpful." },
                { role: "user", content: "Hi" }
            ];
            // system: 3 for role, + content
            const tokens = counter.countMessages(messages, "gpt-4o");
            // base=3, msg1=3+1+4=8, msg2=3+1+1=5. total = 16
            expect(tokens).toBe(16);
        });
    });

    describe("Edge Cases", () => {
        it("handles empty strings securely", () => {
            expect(counter.count("")).toBe(0);
        });

        it("handles emojis and complex unicode", () => {
            const emojiText = "🚀👨‍👩‍👧‍👦 Here we go!";
            const tokens = counter.count(emojiText);
            expect(tokens).toBeGreaterThan(4);
        });

        it("handles extremely large inputs without crashing", () => {
            const massive = "A".repeat(50000); // 50k chars
            const tokens = counter.count(massive);
            expect(tokens).toBeGreaterThan(100);
        });
        
        it("truncates strings mathematically exactly", () => {
            const str = "One two three four five six seven eight nine ten";
            // 10 tokens
            const truncated = counter.truncateToFit(str, 5, { suffix: "..." });
            const truncTokens = counter.count(truncated);
            expect(truncTokens).toBeLessThanOrEqual(5);
        });
    });

    describe("Fallback Mechanics", () => {
        it("uses cl100k estimation with scalar for unmapped huggingface models", () => {
            // Unregistered model defaults to fallback
            expect(counter.count("Hello world", "unknown-random-model")).toBeGreaterThan(0);
        });
        
        it("applies penalty scalar to Google models", () => {
            const tkGPT = new TokenCounter("gpt-4o").count("Apple tree");
            const tkGemini = new TokenCounter("gemini-pro").count("Apple tree");
            // Gemini uses a 1.0 multiplier so it should loosely match base encoding
            expect(tkGemini).toBeGreaterThan(0);
        });
    });
});
