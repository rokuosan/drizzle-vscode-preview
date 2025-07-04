// Jest setup file for VSCode extension tests

// Set up global test environment
beforeAll(() => {
  // Any global setup needed
});

afterAll(() => {
  // Any global cleanup needed
});

// Increase timeout for integration tests if needed
jest.setTimeout(10000);

// Mock console methods to reduce noise in tests
global.console = {
  ...console,
  log: jest.fn(),
  debug: jest.fn(),
  info: jest.fn(),
  warn: jest.fn(),
  error: jest.fn(),
};

// Add custom matchers if needed
expect.extend({
  toContainSQL(received: string, expected: string) {
    // Normalize SQL for comparison (remove extra spaces, newlines, etc.)
    const normalizeSQL = (sql: string) => 
      sql.replace(/\s+/g, ' ').trim().toUpperCase();
    
    const normalizedReceived = normalizeSQL(received);
    const normalizedExpected = normalizeSQL(expected);
    
    const pass = normalizedReceived.includes(normalizedExpected);
    
    return {
      pass,
      message: () =>
        pass
          ? `expected SQL not to contain:\n${expected}\n\nReceived:\n${received}`
          : `expected SQL to contain:\n${expected}\n\nReceived:\n${received}`,
    };
  },
});

// Declare custom matchers for TypeScript
declare global {
  namespace jest {
    interface Matchers<R> {
      toContainSQL(expected: string): R;
    }
  }
}

// Export something to make this a module
export {};