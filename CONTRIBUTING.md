# Contributing to Swipeflix

Thanks for your interest in contributing to **Swipeflix**! This guide will help you get set up and follow the project's conventions.

## Project Context & Rules

Before making changes, review the project's source-of-truth documents:

- [CONTEXT.md](./CONTEXT.md) — Game flow, scope, rules, and architecture decisions.
- [DESIGN.md](./DESIGN.md) — Visual design tokens, typography, and component guidelines.
- [AGENTS.md](./AGENTS.md) — Next.js App Router, styling, and security conventions.

> **TMDB Attribution & Secrets:** Keep TMDB API keys/tokens and Neon database credentials strictly server-side in `.env.local` (never prefix them with `NEXT_PUBLIC_`). Keep TMDB attribution visible wherever TMDB data or artwork appears.

## Getting Started

### Prerequisites

- [Node.js](https://nodejs.org/) (v20 or later)
- [Git](https://git-scm.com/)
- `npm` (the repository uses `package-lock.json`)
- A [Neon](https://neon.tech/) Postgres database and a [TMDB](https://www.themoviedb.org/) API read access token

### Local Development Setup

```bash
# Clone the repository
git clone https://github.com/Zaiyai/swipeflix.git
cd swipeflix

# Install dependencies
npm install
```

Create a `.env.local` file in the project root:

```env
DATABASE_URL=postgresql://user:password@host/database?sslmode=require
DATABASE_URL_POOLED=postgresql://user:password@host-pooler/database?sslmode=require
TMDB_API_KEY=your-tmdb-api-key
TMDB_READ_ACCESS_TOKEN=your-tmdb-read-access-token
```

Start the development server:

```bash
npm run dev
```

The app will be running at `http://localhost:3000`.

### Useful Scripts

```bash
npm run dev        # Start the dev server at http://localhost:3000
npm run build      # Production build
npm run lint       # Run ESLint
npm run typecheck  # Typecheck with tsc --noEmit
```

## Branching Strategy

Never commit directly to `dev` or `main`.

| Tier | Branch | Purpose | Pull Request Target |
| :--- | :----- | :------ | :------------------ |
| 1 | Feature branches (`feat/*`, `fix/*`, or topic branches) | Isolated work for features, fixes, docs, and chores | `dev` |
| 2 | `dev` | Reviewed development integration | `main` |
| 3 | `main` | Production / stable | None |

### Workflow

1. **Create a branch** from `dev`:
   ```bash
   git switch dev
   git pull
   git switch -c feat/your-change
   ```

2. **Make your changes** and verify with `npm run typecheck`, `npm run lint`, and `npm run build`.

3. **Commit** with a clear Conventional Commit message.

4. **Push** your branch:
   ```bash
   git push -u origin feat/your-change
   ```

5. **Open a Pull Request** targeting `dev` (or the appropriate integration branch) and request a review.

6. **Address feedback** by pushing additional commits to your branch.

### Merge Rules

- Use a merge commit for PRs and branch promotions. Do not use squash merges.
- Rebase only to update your own feature branch before review or merge; do not rebase or force-push shared branches (`dev`, `main`).

## Commit Message Guidelines

Every commit **must** follow [Conventional Commits 1.0.0](https://www.conventionalcommits.org/):

```text
<type>[optional scope][optional !]: <description>

[optional body]

[optional footer(s)]
```

- `type` is required and lowercase (`feat`, `fix`, `docs`, `chore`, `build`, `ci`, `style`, `refactor`, `perf`, `test`, `revert`).
- Use an optional scope when it adds clarity: `feat(api): add swipe match detection`.
- Keep the description short and imperative.
- Split unrelated changes into separate commits rather than combining multiple types.

Examples:
- `feat(db): add Neon Postgres room and swipe schema`
- `feat(tmdb): fetch trending movie decks server-side`
- `fix(swiping): handle empty deck state gracefully`
- `docs: add CONTRIBUTING.md`

## Pull Request Requirements

- Run `npm run typecheck`, `npm run lint`, and `npm run build` before opening a PR.
- Keep UI responsive across mobile, tablet, and desktop viewports, and ensure swipe/flip interactions work with mouse, trackpad, and touch.
- If your PR changes UI, include screenshots or a screen recording.

## Reporting Bugs / Requesting Features

Please open an issue in the GitHub **Issues** tab with clear steps to reproduce (for bugs) or a concise description of the proposed behavior (for features).
