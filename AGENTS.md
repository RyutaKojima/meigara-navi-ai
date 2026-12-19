<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

## 開発ワークフロー（実装完了後の自律PR作成）

- コードの実装および検証（`npx tsc --noEmit` / `npm run lint` / `npm run build` 等）が完了したら、ユーザーからの追加指示を待たずに自律的に **フィーチャーブランチ作成 → コミット → プッシュ → GitHub Pull Request 作成** まで進めること。
- `main` ブランチへ直接プッシュせず、変更内容に応じたブランチ名（例: `feat/...`, `fix/...`, `docs/...`）を作成して `main` 向けの PR を開くこと。
- PR 作成後は、作成した PR の URL と変更概要・検証結果をユーザーへ報告すること。
- ユーザーから「PR は作らないで」「ローカル変更のみで止めて」等の明示的な指示がある場合のみ例外とする。
