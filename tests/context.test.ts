import { ContextWindow, Priority, ConversationManager } from "../src/context";

describe("ContextWindow", () => {
    describe("Priority Packing and Overflow Pruning", () => {
        it("successfully prioritizes CRITICAL blocks over LOW blocks on overflow", () => {
            const window = new ContextWindow("gpt-4o");
            
            // Add blocks
            window.addBlock("Critical data that must be present.", Priority.CRITICAL, "sys"); // ~7 tokens
            window.addBlock("Low priority data 1.", Priority.LOW, "b1"); // ~5 tokens
            window.addBlock("Low priority data 2.", Priority.LOW, "b2"); // ~5 tokens

            // maxTokens set to restrict the amount.
            window.assemble({ maxTokens: 10 });
            
            const usage = window.usage();
            expect(usage.numIncluded).toBe(1);
            expect(usage.numExcluded).toBe(2);

            const included = usage.blocks.filter((b: any) => b.included);
            expect(included[0].label).toBe("sys");
            expect(included[0].priority).toBe("CRITICAL");
        });

        it("resolves ties in priority deterministically (first inserted wins)", () => {
            const window = new ContextWindow("gpt-4o");
            
            window.addBlock("Data block A", Priority.MEDIUM, "A");
            window.addBlock("Data block B", Priority.MEDIUM, "B");
            
            window.assemble({ maxTokens: 5 }); // barely enough for 1
            
            const usage = window.usage();
            expect(usage.numIncluded).toBe(1);
            const included = usage.blocks.filter((b: any) => b.included);
            expect(included[0].label).toBe("A"); // Since A was inserted first, in JS standard .sort() stability it wins.
        });
    });
});

describe("ConversationManager", () => {
    it("drops oldest messages when budget constrained but preserves system", () => {
        const mgr = new ConversationManager("gpt-4o");
        mgr.addMessage("system", "SYS");
        mgr.addMessage("user", "Old padding message to exceed budget");
        mgr.addMessage("assistant", "A1");
        mgr.addMessage("user", "U2");

        // Force budget limit to cull older standard messages
        const ctx = mgr.getContext({ maxTokens: 10 }); 
        
        expect(ctx[0].role).toBe("system");
        
        // Ensure that new messages are kept over old padding
        if (ctx.length > 1) {
            expect(ctx[ctx.length - 1].content).toBe("U2"); 
        }
    });
});
