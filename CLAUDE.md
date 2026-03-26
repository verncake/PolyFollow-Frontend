# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Repository Overview

This is the **frontend repository** for the Polymarket Follow-Alpha System. All Next.js/React frontend code lives here.

## Repository Status

- **Main branch**: `main`
- **This repository contains**: All frontend source code
- **Backend code**: Lives in [PolyFollow-Backend](https://github.com/verncake/PolyFollow-Backend)
- **Documentation**: Lives in [PolyFollow](https://github.com/verncake/PolyFollow)

## Development Setup

```bash
# Clone and setup
cd PolyFollow-Frontend
npm install

# Run development server
npm run dev

# Build for production
npm run build

# Run tests
npm test

# Run linter
npm run lint
```

## Project Structure

```
PolyFollow-Frontend/
├── app/                        # Next.js App Router
│   ├── leaderboard/
│   │   └── page.tsx            # Leaderboard page
│   └── profile/[address]/
│       └── page.tsx            # Trader profile page
├── components/                  # React components
│   ├── leaderboard/            # Leaderboard-specific components
│   └── profile/                # Profile-specific components
├── lib/                        # Utilities
│   ├── supabase.ts             # Supabase client
│   └── utils.ts                # Helper functions
├── prisma/                     # Prisma schema
│   └── schema.prisma
├── package.json
├── tsconfig.json
└── tailwind.config.ts
```

## Key Technologies

- **Next.js 14** - App Router framework
- **React 18** - UI library
- **TypeScript** - Type safety
- **Tailwind CSS** - Styling (Polymarket dark theme)
- **Shadcn UI** - Component library (Radix UI)
- **React Query** - Server state management
- **React Table** - Data tables
- **Prisma** - ORM (for Supabase)

## Coding Rules

### MUST Follow

1. **Server Components First**: Use Next.js Server Components by default, Client Components only when needed
2. **TypeScript**: Always use explicit types, no `any`
3. **Tailwind Classes**: Use Tailwind for styling, follow dark theme (#0D0D0D background)
4. **React Query**: Use for all data fetching, no direct fetch in components
5. **Error Handling**: Always handle loading/error states in components

### Component Pattern

```tsx
// Good pattern for data-fetching components
export function LeaderboardTable() {
  const { data, isLoading, error } = useQuery({
    queryKey: ['leaderboard'],
    queryFn: fetchLeaderboard,
  })

  if (isLoading) return <Skeleton />
  if (error) return <ErrorMessage error={error} />

  return <DataTable data={data} />
}
```

### File Naming

- **Pages**: `page.tsx`
- **Components**: `ComponentName.tsx`
- **Utilities**: `utilName.ts`
- **Types**: `types.ts`

## Polymarket Dark Theme

The UI uses a custom dark theme inspired by Polymarket:

- **Background**: `#0D0D0D`
- **Surface**: `#1A1A1A`
- **Border**: `#2D2D2D`
- **Text Primary**: `#FFFFFF`
- **Text Secondary**: `#A0A0A0`
- **Accent**: `#FF6B35` (Polymarket orange)

## Key Pages

### /leaderboard

Displays top traders with:
- Rank, address, score badge
- 10-dimension scores
- Sorting and filtering

### /profile/[address]

Trader detail page with:
- Asset overview card
- Active positions list
- Closed positions list
- Activity history
- 10-dimension radar chart

## API Integration

The frontend communicates with the backend via REST API:

```
GET  /api/v1/account/{address}
GET  /api/v1/account/{address}/positions
GET  /api/v1/account/{address}/closed-positions
GET  /api/v1/account/{address}/trades
GET  /api/v1/account/{address}/activity
GET  /api/v1/account/{address}/stats
GET  /api/v1/leaderboard
GET  /api/v1/leaderboard/top
GET  /api/v1/leaderboard/trader/{address}
```

Configure API base URL in environment variables:
```
NEXT_PUBLIC_API_URL=http://localhost:8000
```

## Commit & PR Process

1. Create feature branch: `git checkout -b feat/your-feature`
2. Commit with conventional message: `feat: add new feature`
3. Push and create PR to `main`
4. Ensure build passes: `npm run build`
5. Request review

## Environment Variables

```env
NEXT_PUBLIC_SUPABASE_URL=https://xxx.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=xxx
NEXT_PUBLIC_API_URL=http://localhost:8000
```
