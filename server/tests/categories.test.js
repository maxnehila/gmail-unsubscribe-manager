import { describe, it, expect } from 'vitest';

// Regression test for: "ReferenceError: Cannot access 'store' before initialization"
// Bug: categories.js imported store from index.js and accessed store.categories
// at module level (line 12), causing error due to circular dependency.
// Fix: Moved initialization into lazy ensureCategories() helper function.

describe('categories router - circular dependency regression test', () => {
  it('should not access store at module level during import', async () => {
    // This test verifies the fix pattern is in place.
    // The bug was: "if (!store.categories)" at module level (outside any function)
    // caused "ReferenceError: Cannot access 'store' before initialization"
    // The fix: wrap in ensureCategories() function that's called lazily

    const fs = await import('fs/promises');
    const path = await import('path');
    const { fileURLToPath } = await import('url');

    const __filename = fileURLToPath(import.meta.url);
    const __dirname = path.dirname(__filename);
    const categoriesPath = path.join(__dirname, '../routes/categories.js');
    const content = await fs.readFile(categoriesPath, 'utf-8');

    // Ensure ensureCategories helper exists
    expect(content).toContain('function ensureCategories()');

    // The problematic pattern was:
    // if (!store.categories) {
    //   store.categories = { ... };
    // }
    // at module level (not inside any function)
    //
    // With the fix, this is now wrapped in ensureCategories function,
    // which is only called inside route handlers.
    //
    // Check that there's no standalone "if (!store.categories)" at module level
    // The fix pattern wraps it inside "function ensureCategories()"
    const moduleLevelPattern = /^if\s*\(\s*!store\.categories\s*\)/m;
    const hasModuleLevelIfStatement = moduleLevelPattern.test(content);
    expect(hasModuleLevelIfStatement).toBe(false);
  });

  it('should have ensureCategories function that initializes store.categories lazily', async () => {
    const fs = await import('fs/promises');
    const path = await import('path');
    const { fileURLToPath } = await import('url');

    const __filename = fileURLToPath(import.meta.url);
    const __dirname = path.dirname(__filename);
    const categoriesPath = path.join(__dirname, '../routes/categories.js');
    const content = await fs.readFile(categoriesPath, 'utf-8');

    // Find ensureCategories function
    const ensureFunctionMatch = content.match(/function ensureCategories\(\)\s*\{[\s\S]*?\n\}/);
    expect(ensureFunctionMatch).not.toBeNull();

    const ensureFunction = ensureFunctionMatch[0];

    // It should check for store.categories and initialize if needed
    expect(ensureFunction).toContain('if (!store.categories)');
    expect(ensureFunction).toContain('store.categories =');
    expect(ensureFunction).toContain('emailsByCategory');
    expect(ensureFunction).toContain('stats');
    expect(ensureFunction).toContain('scanProgress');
    expect(ensureFunction).toContain('return store.categories');
  });

  it('should call ensureCategories in route handlers instead of accessing store.categories directly', async () => {
    const fs = await import('fs/promises');
    const path = await import('path');
    const { fileURLToPath } = await import('url');

    const __filename = fileURLToPath(import.meta.url);
    const __dirname = path.dirname(__filename);
    const categoriesPath = path.join(__dirname, '../routes/categories.js');
    const content = await fs.readFile(categoriesPath, 'utf-8');

    // Route handlers should use ensureCategories() pattern
    // Example: const categories = ensureCategories();
    const callCount = (content.match(/ensureCategories\(\)/g) || []).length;

    // Should be called multiple times in various route handlers
    expect(callCount).toBeGreaterThanOrEqual(5);
  });
});
