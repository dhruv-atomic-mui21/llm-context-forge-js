import { TokenCounter, DocumentChunker, ContextWindow, Priority, CostCalculator, ContextCompressor } from "./src";

// 1. Token Counter
const counter = new TokenCounter("gpt-4o");
const text = "Hello world! This is a test of the llm-context-forge for npm.";
console.log(`Tokens for "${text}":`, counter.count(text));

// 2. Document Chunker
const chunker = new DocumentChunker();
console.log("\nChunking result:");
console.dir(chunker.chunk(text, { maxTokens: 5, overlapTokens: 0 }), { depth: null });

// 3. Priority Window
const window = new ContextWindow();
window.addBlock("System: You are an AI.", Priority.CRITICAL, "system");
window.addBlock("Data: some background info.", Priority.LOW, "rag");
console.log("\nAssembled Context (maxTokens = 100):");
console.log(window.assemble({ maxTokens: 100 }));
console.log(window.usage());

// 4. Cost Estimator
const calc = new CostCalculator("gpt-4o");
console.log("\nCost for prompt: $" + calc.estimatePrompt(10000).usd.toFixed(6));

// 5. Context Compression
const compressor = new ContextCompressor();
const longText = "This is the first sentence. This is the second sentence, it contains slightly more words. This is the third sentence, which is even longer so it gets prioritized.";
const compressed = compressor.compress(longText, { targetTokens: 10 });
console.log("\nCompressed Result:");
console.log(compressed);
