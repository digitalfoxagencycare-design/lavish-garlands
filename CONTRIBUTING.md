# Contributing to Lavish Garlands

## Branching & Pull Request Workflow

1. Branch off `main` using a descriptive Conventional Commit prefix (`feat/...`, `fix/...`, `docs/...`, `chore/...`).
2. Keep changes scoped strictly to the Lavish Garlands repository—never add references or dependencies on external client projects.
3. Follow [Conventional Commits](https://www.conventionalcommits.org/) for all commit messages (for example, `feat(booking): ...`, `fix(mobile): ...`, `docs(project): ...`).
4. Run all local checks before opening a pull request:
   ```bash
   npm ci
   npm run check
   npm run test:e2e
   ```
5. Open a pull request using `.github/pull_request_template.md`, wait for all `CI` checks to pass, and squash-merge into `main`.

## Coding Standards

- JavaScript: ES Modules (`dist/js/`), strict ESLint compliance (`no-console`, `eqeqeq`, `prefer-const`), zero `innerHTML` string injection, explicit `document.getElementById` references.
- CSS & HTML: Must pass Stylelint, `html-validate`, and Prettier formatting (`npm run format:check`).
- Security: Never add inline `<script>` or `<style>` blocks that weaken the strict `Content-Security-Policy`, and never commit secrets or credentials.
