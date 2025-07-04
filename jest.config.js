/** @type {import('jest').Config} */
module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  roots: ['<rootDir>/src'],
  testMatch: ['**/__tests__/**/*.test.ts'],
  transform: {
    '^.+\\.ts$': ['ts-jest', {
      tsconfig: {
        module: 'commonjs',
        target: 'ES2020',
        lib: ['ES2020'],
        sourceMap: true,
        strict: true,
        skipLibCheck: true,
        esModuleInterop: true,
      },
    }],
  },
  moduleFileExtensions: ['ts', 'js', 'json'],
  collectCoverage: true,
  coverageDirectory: 'coverage',
  coverageReporters: ['text', 'lcov', 'html'],
  coveragePathIgnorePatterns: [
    '/node_modules/',
    '/out/',
    '/__tests__/',
  ],
  moduleNameMapper: {
    // Mock the vscode module since it's not available in test environment
    '^vscode$': '<rootDir>/src/__mocks__/vscode.ts',
  },
  testPathIgnorePatterns: [
    '/node_modules/',
    '/out/',
  ],
  setupFilesAfterEnv: ['<rootDir>/src/__tests__/setup.ts'],
};