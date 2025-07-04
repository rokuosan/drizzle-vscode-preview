# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

This is a VSCode extension that displays Drizzle ORM-generated SQL queries inline when writing Drizzle code. The extension detects Drizzle query patterns and shows the corresponding SQL either as CodeLens (above the line) or as decorations (inline).

## Build and Development Commands

```bash
# Install dependencies
npm install

# Compile TypeScript to JavaScript
npm run compile

# Watch mode - recompiles on file changes
npm run watch

# Prepare for VSCode extension publishing
npm run vscode:prepublish
```

## Architecture and Key Components

### Extension Structure
The extension follows VSCode's standard extension architecture with TypeScript source files in `/src` compiled to CommonJS modules in `/out`.

### Core Components

1. **Extension Entry Point (`src/extension.ts`)**
   - Manages extension lifecycle and configuration
   - Registers CodeLens providers or decoration providers based on display mode
   - Handles toggle command for enabling/disabling previews
   - Monitors editor changes to update SQL previews in real-time

2. **Drizzle SQL Analyzer (`src/analyzer.ts`)**
   - Core logic for detecting Drizzle query patterns using regex
   - Extracts multi-line queries by tracking parentheses balance
   - Generates simplified SQL previews (placeholder-based, not actual Drizzle compilation)
   - Returns `SqlPreview` objects with line number, SQL text, and position

3. **CodeLens Provider (`src/codeLensProvider.ts`)**
   - Implements VSCode's `CodeLensProvider` interface
   - Creates non-clickable CodeLens items that display SQL above code lines
   - Can be toggled on/off via the `enabled` state

4. **Preview Provider (`src/previewProvider.ts`)**
   - Handles decoration-based SQL display with virtual text
   - Creates inline decorations with hover messages
   - Manages decoration lifecycle and positioning

### Key Patterns

- **Pattern Detection**: Uses regex patterns to identify Drizzle methods like `db.select()`, `.from()`, `.where()`, `.innerJoin()`, etc.
- **Multi-line Query Support**: Tracks parentheses balance to extract queries spanning multiple lines
- **Display Modes**: Supports two display modes configurable via settings:
  - `codeLens`: Shows SQL as gray text above the line
  - `decoration`: Shows SQL as inline decoration with background highlighting

### Configuration

The extension supports three configuration options:
- `drizzleSqlPreview.enabled`: Toggle preview on/off
- `drizzleSqlPreview.dialect`: SQL dialect (postgresql/mysql/sqlite) - not fully implemented
- `drizzleSqlPreview.displayMode`: How to display SQL (codeLens/decoration)

## Important Notes

- The current SQL generation is simplified and uses placeholders rather than actual Drizzle query compilation
- The extension activates on TypeScript and JavaScript files
- Performance consideration: Analyzes entire document on each change (could be optimized for large files)
- Japanese comments are present in the code (e.g., "設定を読み込む" = "Load settings")