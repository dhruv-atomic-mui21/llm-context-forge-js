import { CostCalculator } from "../src/cost";
import { ModelRegistry } from "../src/models";

describe("CostCalculator", () => {
    const calc = new CostCalculator("gpt-4o");

    describe("Mathematical Validity", () => {
        it("calculates exact prompt costs based on pure token math", () => {
            // GPT-4o input cost is $0.005 per 1k tokens
            const model = ModelRegistry.get("gpt-4o");
            expect(model.inputCostPer1k).toBe(0.005);
            
            // 100,000 tokens should cost exactly $0.50
            const cost = calc.estimatePrompt(100000, "gpt-4o");
            expect(cost.usd).toBeCloseTo(0.50, 4);
        });

        it("calculates exact output costs", () => {
            // GPT-4o output cost is $0.015 per 1k tokens
            const cost = calc.estimateCompletion(100000, "gpt-4o");
            expect(cost.usd).toBeCloseTo(1.50, 4); // 100 * 0.015 = 1.50
        });

        it("aggregates conversation costs (input + assumed output)", () => {
            const msgs = [{ role: "user", content: "Test" }]; // ~4 tokens
            // Assume 500 output tokens.
            const cost = calc.estimateConversation(msgs, { assumedOutputTokens: 500 });
            
            // 4 tokens input = 0.00002
            // 500 tokens output = 0.0075
            expect(cost.inputUsd).toBeGreaterThan(0);
            expect(cost.outputUsd).toBeCloseTo(0.0075, 4);
            expect(cost.totalUsd).toBeCloseTo(cost.inputUsd + cost.outputUsd, 6);
        });
    });
});
