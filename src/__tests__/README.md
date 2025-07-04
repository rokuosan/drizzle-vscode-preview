# Testing Guide for Drizzle SQL Preview VSCode Extension

## Test Structure

```
src/
├── __tests__/
│   ├── analyzer.test.ts      # Unit tests for DrizzleSqlAnalyzer
│   ├── schemaParser.test.ts  # Unit tests for DrizzleSchemaParser
│   ├── integration.test.ts   # Integration tests
│   ├── setup.ts             # Jest setup and custom matchers
│   └── helpers/
│       └── mockSchema.ts    # Mock data helpers
└── __mocks__/
    └── vscode.ts            # Mock implementation of VSCode API
```

## Running Tests

```bash
# Run all tests
npm test

# Run tests in watch mode
npm run test:watch

# Run tests with coverage
npm run test:coverage

# Run only unit tests
npm run test:unit
```

## Writing Tests

### Unit Tests

Unit tests should focus on testing individual methods and classes in isolation:

```typescript
describe('DrizzleSqlAnalyzer', () => {
  let analyzer: DrizzleSqlAnalyzer;

  beforeEach(() => {
    analyzer = new DrizzleSqlAnalyzer();
  });

  it('should detect basic select queries', async () => {
    const code = 'const users = await db.select().from(userTable);';
    const results = await analyzer.analyze(code);
    
    expect(results).toHaveLength(1);
    expect(results[0].sql).toContain('SELECT');
  });
});
```

### Integration Tests

Integration tests verify that multiple components work together correctly:

```typescript
describe('Integration Tests', () => {
  it('should generate SQL with proper table and column names', async () => {
    // Test analyzer with schema context
  });
});
```

### Custom Matchers

The test setup includes custom Jest matchers:

- `toContainSQL(expected)`: Compares SQL strings ignoring whitespace differences

```typescript
expect(result.sql).toContainSQL('SELECT * FROM users');
```

## Mocking VSCode API

The VSCode API is automatically mocked in tests. The mock includes:

- Position and Range classes
- Uri class
- Workspace configuration
- Window methods (showInformationMessage, etc.)
- Language features (diagnostics, code lens, etc.)

## Test Data Helpers

Use the mock schema helpers for consistent test data:

```typescript
import { mockUserTable, mockPostTable, createTestSchema } from './helpers/mockSchema';

const schema = createTestSchema([
  {
    objectName: 'users',
    tableName: 'users',
    columns: { id: 'id', name: 'name' }
  }
]);
```

## Coverage

Test coverage reports are generated in the `coverage/` directory. Open `coverage/lcov-report/index.html` to view detailed coverage information.

## Debugging Tests

1. Add `debugger` statements in your test or source code
2. Run tests in debug mode:
   ```bash
   node --inspect-brk node_modules/.bin/jest --runInBand
   ```
3. Open Chrome DevTools or use VSCode's debugger

## Best Practices

1. **Isolate Tests**: Each test should be independent and not rely on other tests
2. **Use Descriptive Names**: Test names should clearly describe what they're testing
3. **Mock External Dependencies**: Always mock VSCode API and file system operations
4. **Test Edge Cases**: Include tests for error conditions and edge cases
5. **Keep Tests Fast**: Unit tests should run quickly; use mocks instead of real I/O