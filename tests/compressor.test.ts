import { ContextCompressor, CompressionStrategy } from "../src/compressor";

describe("ContextCompressor", () => {
    const compressor = new ContextCompressor("gpt-4o");

    describe("Semantic Fidelity", () => {
        it("preserves important sentences using extractive TF-IDF", () => {
            // Sentence 2 is rich in unique complex terms, Sentence 1 is trivial
            const text = "This is a simple sentence. However, this subsequent quantum entanglement configuration matrix requires deep analysis.";
            
            const result = compressor.compress(text, { targetTokens: 15, strategy: CompressionStrategy.EXTRACTIVE });

            // Expect it to keep the second sentence rather than the first.
            expect(result.text).toContain("quantum entanglement");
            expect(result.compressedTokens).toBeDefined(); // verify TS compiles
            expect(result.savingsPct).toBeGreaterThanOrEqual(0);
        });
    });

    describe("Middle-Out Truncation", () => {
        it("trims the center while keeping front and tail", () => {
            const longText = "START OF FILE. " + "Middle noise padding data ".repeat(100) + "END OF FILE.";
            
            // Very restrictive token amount
            const result = compressor.compress(longText, { targetTokens: 30, strategy: CompressionStrategy.MIDDLE_OUT });
            
            expect(result.text).toContain("START OF FILE");
            expect(result.text).toContain("END OF FILE");
            expect(result.text).toContain("middle content removed");
            expect(result.compressedTokens).toBeLessThanOrEqual(30);
        });
    });
    
    describe("Map Reduce", () => {
        it("combines summaries", () => {
            const text = "A. B. C. D. E. F. G. H. I. J. K. L. M. N. O. P.";
            const res = compressor.compress(text, { targetTokens: 10, strategy: CompressionStrategy.MAP_REDUCE });
            expect(res.compressedTokens).toBeLessThanOrEqual(10);
        });
    });
});
