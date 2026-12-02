# Contributing to ErgoBreak

Thanks for your interest in improving ErgoBreak!

## Getting Started

1. Fork the repository and clone your fork locally.
2. Install dependencies:
   ```bash
   npm install
   ```
3. Create a feature branch from `main`:
   ```bash
   git checkout -b feat/your-feature-name
   ```

## Before Opening a Pull Request

Please verify both the Rust engine tests and the TypeScript/Vite build pass:

```bash
cd src-tauri && cargo test
cd .. && npm run build
```

Keep commits focused (one feature or fix per PR) and avoid committing generated files under `src-tauri/target/`, `dist/`, or `node_modules/`.
