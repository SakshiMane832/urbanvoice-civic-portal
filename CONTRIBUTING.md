# Contributing to UrbanVoice

Thanks for your interest in contributing! 🎉

## Getting Started

1. **Fork** the repository
2. **Clone** your fork:
   ```bash
   git clone https://github.com/<your-username>/urbanvoice-civic-portal.git
   cd urbanvoice-civic-portal
   ```
3. **Install** dependencies:
   ```bash
   bun install   # or npm install
   ```
4. **Set up** the database:
   ```bash
   bun run db:push
   ```
5. **Start** the dev server:
   ```bash
   bun run dev
   ```
6. Open http://localhost:3000

## Ways to Contribute

- 🐛 **Report bugs** — open an issue with steps to reproduce
- ✨ **Suggest features** — open an issue with the "enhancement" label
- 📝 **Improve docs** — fix typos, add examples, clarify instructions
- 🎨 **Improve UI/UX** — better mobile layout, accessibility, animations
- 🧪 **Add tests** — we currently have none; help us start!
- 🌍 **Translate** — add multi-language support

## Pull Request Process

1. Create a branch: `git checkout -b feat/my-feature`
2. Make your changes, run `bun run lint` to verify
3. Commit with **conventional commits**:
   - `feat:` new feature
   - `fix:` bug fix
   - `docs:` documentation only
   - `refactor:` code change that neither fixes a bug nor adds a feature
4. Push: `git push origin feat/my-feature`
5. Open a PR with a clear description and screenshots (if UI change)

## Code Style

- **TypeScript** throughout
- Use existing **shadcn/ui** components instead of installing new ones
- Run `bun run lint` before submitting — must pass with zero errors
- Follow the existing file structure (`src/lib/` for domain logic, `src/app/api/` for routes)

## Issue Labels

| Label | Meaning |
| --- | --- |
| `good first issue` | Beginner-friendly — start here! |
| `help wanted` | We actively want help with this |
| `enhancement` | New feature suggestion |
| `bug` | Something is broken |
| `documentation` | Doc-only changes |
| `hacktoberfest` | Eligible for Hacktoberfest |

## Code of Conduct

Be kind. Be patient. Be inclusive. Harassment of any kind will not be tolerated.

## Questions?

Open a discussion in the **Discussions** tab — we're happy to help!
