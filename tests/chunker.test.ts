import { DocumentChunker, ChunkStrategy } from "../src/chunker";

describe("DocumentChunker", () => {
    const chunker = new DocumentChunker("gpt-4o");

    describe("Constraint Enforcement", () => {
        it("never exceeds maxTokens using paragraph strategy", () => {
            const text = "P1\n\nP2\n\nP3\n\nP4\n\nP5";
            const chunks = chunker.chunk(text, { strategy: ChunkStrategy.PARAGRAPH, maxTokens: 5, overlapTokens: 0 });
            
            expect(chunks.length).toBeGreaterThan(1);
            chunks.forEach(c => {
                expect(c.tokenCount).toBeLessThanOrEqual(5);
            });
        });

        it("force splits single lines that exceed limits", () => {
            const massiveLine = "word ".repeat(500); // 500 words, ~500 tokens
            const chunks = chunker.chunk(massiveLine, { maxTokens: 50, overlapTokens: 0 });

            // Since there are no semantic boundaries, it must force-split
            expect(chunks.length).toBeGreaterThan(1);
            chunks.forEach(c => {
                expect(c.tokenCount).toBeLessThanOrEqual(50);
            });
        });
    });

    describe("Overlap Handling", () => {
        it("maintains overlap logic without infinite loops", () => {
            const text = "A. B. C. D. E. F. G. H. I. J. K. L. M. N. O. P. Q. R. S. T. U. V. W. X. Y. Z.";
            // Very small maxTokens to force constant chunking
            const chunks = chunker.chunk(text, { strategy: ChunkStrategy.SENTENCE, maxTokens: 5, overlapTokens: 2 });
            
            expect(chunks.length).toBeGreaterThan(5);
            // Overlap means chunk 2 starts with some text from chunk 1
            const tokens = chunks.map(c => c.tokenCount);
            tokens.forEach(t => expect(t).toBeGreaterThan(0));
        });
    });
});
