# Pokémon Research Skill

Pokémon Championsの対戦考察・構築記事・技の例外・モチーフを調べる非公式のチャット用スキルです。チャット側のモデルと、調査先を絞って短い根拠を返すNode.jsのCLIを組み合わせます。APIキーや専用サーバーは不要です。

## VMを使えるチャットから

このリポジトリをZIPで渡すか、VMで次を実行し、[SKILL.md](SKILL.md)を読み込ませてください。スキルフォルダを指定できる環境では、展開したフォルダ名を `pokemon-research` にします。Node.js 22.13以上、npm、公開サイトへのHTTPS接続が必要です。

```sh
git clone https://github.com/S0regielek1/pokemon-research-skill.git pokemon-research
cd pokemon-research
npm ci --ignore-scripts --no-audit --no-fund
npm test
node scripts/cli.mjs "ガブリアスはダブルでなぜ強い？"
node scripts/cli.mjs "いわなだれの最近の変更は？"
node scripts/cli.mjs "上位構築記事を探して" ガブリアス Garchomp 445 0445-00
```

CLIはJSONを返します。自動で名前を特定できる種は限られます。任意の種は和名・英名・全国番号を明示し、構築記事には確認した姿IDを加えてください。姿の派生形にはJSON入力の `alternate: true` を指定します。2種以上は対象ごとに分けて実行します。非対応のURLを作って補わないでください。

```sh
echo '{"question":"ダブルの型を考察","name":"ウォッシュロトム","english":"Rotom","number":479,"dexid":"0479-02","alternate":true}' | node scripts/cli.mjs -
node scripts/cli.mjs "ガブリアスのモチーフは？" --plan
```

## 対応範囲

- [ルートとURL](scripts/routes.mjs)で形式・意図・対象シーズンを選び、[取得処理](scripts/research.mjs)と[本文抽出](scripts/extract.mjs)で候補を検査します。構築記事は先頭ページにある対象IDのカードに限り、対応する原著の公開部分を確認します。網羅検索や実機検証、全種のデータベースは含みません。
- 直接の確認例はガブリアスのシングル・ダブル、メガガブリアスＺ、デカハンマーとアンコール、12月2日の変更、M-9の適用期間です。個別に登録された記事は当時の資料です。最新情報は公式発表で再確認してください。
- `ok` は抽出成功、`discovery` は記事の索引、`link_only` は参照リンクのみです。取得不可や該当なしは出場不可を意味しません。手元の利用可能なWikiのHTMLは[専用の節抽出](scripts/wiki.mjs)に標準入力で渡せます。
- 通常は最大2〜3ページ、深掘りは最大5ページ。最大2並列で、全体6秒、1件3.2秒、展開後1件2 MiB・合計5 MiB。抽出結果は同一プロセスのメモリだけで1〜5分再利用します。CLIを終了すれば消えます。
- 資料は各掲載元のものです。利用規約・robots・著作権を尊重してください。アクセス制限は回避しません。ログイン・秘密情報を必要とする資料を渡さず、掲載元のURLと対象時点を添えて要約してください。Wiki本文、画像、ゲームデータ、モデルや認証設定は配布していません。
- 追加するときは[許可先](scripts/transport.mjs)、ルート、抽出処理、[固定入力テスト](scripts/research.test.mjs)を一緒に更新してください。対象姿や別作品の誤一致も試してください。

作成支援　Codex
