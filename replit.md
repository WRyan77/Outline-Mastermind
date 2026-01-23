# MemoFlow - Outline Memorization Tool

## Overview

MemoFlow is a gamified study tool designed to help users memorize outlines and texts through active recall. Users upload or paste an outline, view it briefly to memorize, then attempt to recall each line from memory. The application scores responses based on accuracy using Levenshtein distance comparison and provides feedback with visual celebrations (confetti) and sound effects.

The app follows a simple flow: Upload → Memorize → Recall → Results. It supports multiple difficulty levels that adjust memorization time, and maintains a local leaderboard in browser storage.

## User Preferences

Preferred communication style: Simple, everyday language.

## System Architecture

### Frontend Architecture
- **Framework**: React with TypeScript, using Vite as the build tool
- **Styling**: Tailwind CSS v4 with custom dark theme (cyan/teal and purple accents)
- **UI Components**: shadcn/ui component library with Radix UI primitives
- **Animations**: Framer Motion for transitions and visual feedback
- **State Management**: React useState for local component state; no global state management library
- **Fonts**: Space Grotesk (sans-serif) and JetBrains Mono (monospace) from Google Fonts

### Backend Architecture
- **Runtime**: Node.js with Express
- **Development**: tsx for TypeScript execution in development
- **Build**: esbuild bundles server code; Vite builds the client
- **Static Serving**: Express serves built static files in production

### Data Storage
- **Database**: PostgreSQL with Drizzle ORM
- **Schema Location**: `shared/schema.ts` defines tables using Drizzle's pgTable
- **Current Schema**: Basic users table with id, username, password fields
- **Migrations**: Drizzle Kit manages migrations in `./migrations` directory
- **In-Memory Fallback**: MemStorage class provides in-memory storage for development/testing

### Client-Server Communication
- **Pattern**: REST API with `/api` prefix for all routes
- **Data Fetching**: TanStack React Query configured for caching
- **API Helper**: `apiRequest` utility function in `client/src/lib/queryClient.ts`

### Game Logic
- **Outline Parsing**: Converts indented text into structured OutlineNode objects
- **Scoring**: Levenshtein distance algorithm calculates text similarity
- **Difficulty Levels**: Variable memorization times based on selected level
- **Results Storage**: Local leaderboard persisted in localStorage

### Project Structure
```
client/           # Frontend React application
  src/
    components/   # UI components (game/, ui/)
    hooks/        # Custom React hooks
    lib/          # Utilities and game logic
    pages/        # Page components
server/           # Backend Express application
  routes.ts       # API route definitions
  storage.ts      # Data access layer
  static.ts       # Static file serving
shared/           # Shared code between client/server
  schema.ts       # Database schema definitions
```

## External Dependencies

### Database
- **PostgreSQL**: Primary database, connection via DATABASE_URL environment variable
- **Drizzle ORM**: Database toolkit for type-safe queries and migrations

### Frontend Libraries
- **Radix UI**: Accessible component primitives for dialogs, dropdowns, tooltips, etc.
- **Framer Motion**: Animation library for smooth transitions
- **canvas-confetti**: Celebration effects on game completion
- **mammoth**: DOCX file parsing for outline uploads
- **date-fns**: Date formatting utilities

### Build & Development
- **Vite**: Frontend build tool with HMR support
- **esbuild**: Fast JavaScript bundler for server code
- **Tailwind CSS**: Utility-first CSS framework
- **TypeScript**: Type checking across the codebase

### Replit-Specific
- **@replit/vite-plugin-runtime-error-modal**: Error overlay in development
- **@replit/vite-plugin-cartographer**: Development tooling
- **@replit/vite-plugin-dev-banner**: Development environment indicator