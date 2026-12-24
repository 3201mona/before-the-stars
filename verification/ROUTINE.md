# BTS 開発・検証ルーティン（β22 基準、2026-12-07）

## 目的と採用範囲
日常開発時に少量の検査を機械的に再実行し、重要変更のみ長期試遊・画面検査へ進む。公開プレイヤーのゲーム実行中には新規ログ、計測、画像、通信、データベースを追加しない。検証ルーティン自体はゲームロジック・UI・地図・音声に影響しない。Ver.1.1 β1 の財政試験モジュールは独立した機能変更。

### 使い方（開発ZIPを展開し、ゲームルートで実行）
Node.js 18以上とGit（公開HEAD確認時）があれば通常ルーティンを実行できる。
```sh
node verification/run-routine.cjs
```
| 場面 | コマンド | 実行内容 |
|---|---|---|
| 文言・軽微な変更 | `node verification/run-routine.cjs --profile=static` | 公開差分・JS構文・主要局所テスト。試遊なし |
| 通常開発 | `node verification/run-routine.cjs` | 既存回帰＋セーブ契約、新規議会ケース、両陣営先手各1か月 |
| 戦闘・AI・政治・補給 | `node verification/run-routine.cjs --profile=deep` | 同じ回帰＋2種のseed×両陣営先手、各6か月 |
| 長期間のAI傾向 | `node verification/run-routine.cjs --months=12 --seeds=11,29 --details` | 4試行、月別・選択理由記録 |
| 公開前／UI・保存変更 | `node verification/run-routine.cjs --browser` | 通常検査＋隔離Chromiumで両陣営起動、実際の保存API・保存領域・復元・改ざん拒否 |
| ネット不通 | `node verification/run-routine.cjs --offline` | 固定基準との差分のみ。公開最新版の確認は未実施 |

`--months=1..60`、`--seeds=11,29`（1〜4種の正整数）、`--details`、`--help` をサポート。試行は順番に実行（同時に何本もゲームを起動しない）。通常は約1分の目安（環境による）。長期試遊は必要時のみ、終了理由・最後の経過月を見る。各子プロセスは時間上限（試遊1本最大15分、既存回帰75秒、ブラウザ150秒）、出力256KiB制限。1陣営1ターンのAI選択回数にも上限を設け、進捗なし・異常・不正共同攻撃・状態検査異常を成功扱いしない。新しい一括検査時に直近の自動生成レポートだけ更新し、古いログを毎回積み上げない。

## 記録の読み方
`validation/routine/latest/report.json` が直近実行の一覧。PASS/FAIL/SKIPPED/INCOMPLETE/OFFLINEを区別。
- `beta10_campaign_*_summary.json`：完走月数、命令集計、戦闘・援軍、エラー、最終月。
- `*.jsonl`：月ごとの開始・終了指標。信任・戦争意志・軍資金・動員余力・★・州票・兵力・占拠都市数・補給不足、政治開幕評価と議案可否、取得できるAIの戦略理由・作戦理由・準備段階・信任/戦意の変動。支持率は50都市の単純平均、また58%以上/43〜57%/43%未満の都市数（公式の人口加重州票とは別）。
- `--details`：都市別支持率、選択部隊ID・会戦ID・準備阻害理由（上限つき）も記録。理由はAIが実際に返した値のみ。不明はnull、全候補再計算や対案ランキングはしない。
- 既存の結論／UI対話／演出・戦闘後の全UI効果は再現しないため、AI対AIのエンジン試遊を実ブラウザ完全試遊や勝率測定とは見なさない。先手・プレイヤーフラグを切り替える比較用。自然発生しなかった援軍等は個別の回帰シナリオで検証する。
- セーブ契約テストは本物のシリアライザ・チェックサム・パーサー・復元関数を、隔離されたUIアダプタで実行する。実ブラウザでの手動保存領域の検査とは区別する。
- `--browser` の実行にはPlaywrightと動作するChromiumが必要（オフライン時は既存環境に備える）。`BTS_CHROMIUM=/path/to/chromium` で実体を指定。失敗はFAIL。任意で `BTS_SCREENSHOTS=1` を付けた場合のみ2陣営の画面をPNG化する。目視は画像を実際に開いて行う。手動UIの月次進行・実際の発音は別途実施。

## 公開版との差分
固定基準は main の β22 c51d2b8b69e56f77b3358ad198f6294f64e885be。全Git追跡ファイルのSHA-256とサイズを小型JSONに保存。素材は登録済みハッシュと1回ずつ比較するだけで再ダウンロードしない。現行mainは `git ls-remote` のメタデータだけ取得し、同一ならCURRENT。変更・追加・削除を一覧化し、削除やSTALEをFAILとする。ネット不通時はUNVERIFIED。出力やnode_modules、キャッシュ等は比較から除外。
- `node verification/public-diff.cjs` で差分単独実行。
- Git作業環境では、リモートmainとローカルHEADが一致する場合、固定基準が古くてもHEADのGitオブジェクトから基準を取得する（作業中の変更を基準に混入させない）。それ以外のmain更新後は、最新mainのクリーンな別チェックアウトを用意し、`--public-dir=/path/to/current-public-checkout` を指定すればその実体と比較できる（同じオプションを一括ルーティンでも使用可）。リモートの更新を安全に確認した後、次の開発担当が `node verification/public-diff.cjs --pin-public-dir=/path/to/current-public-checkout` を実行して基準を再生成する（リモートHEAD一致とクリーン状態を強制）。基準更新や統合は自動上書きしない。
- 追加/変更ファイルがあること自体は失敗ではない。意図しない変更や公開版の機能巻き戻しがないか、担当者が差分で確認する。認証、commit/push、公開を自動実行しない。

## 容量管理と運用
通常時はテスト・差分のみ。診断処理はNodeの開発ツール内で動き、本番HTMLからは読み込まれない。無制限行動ログ・毎月の全状態ダンプ・全候補に対する追加推論・常時ブラウザ起動・巨大画像複製・定期自動実行は採用しない。検証レポート/スクリーンショットは `validation/` 下のみで、配布/公開から除外する。検査結果は引き継ぎ記録に要約し、重大な再現ケースのみ必要に応じて別保存する。

## Ver.1.1 β1 財政試験（開発限定）
- 通常ルーティンに財政局所回帰と新旧セーブ契約を含む。
- `node verification/finance-council-comparison.cjs`：王党派の低資金6局面×3信任×8seed×2制度。人工局面であり通常戦役ではない。
- 対照試遊は `node verification/beta10_bounded_ai_campaign.cjs --player=PATRIOT --seed=11 --months=6 --finance=off --tag=off`、同じ引数で `--finance=active --tag=active`。王党派先手も同様。試験ログは開発側のみ、日常は旧制度との二重実行をしない。

### 財政バランスの限定比較（2026-12-10）
通常ルーティンには追加しない任意実験。現行ゲームの財政モジュールを開発側だけで隔離ロードし、現行100%・75%・125%・長期戦支援12月前倒し・全直接交付3月遅延を比較する。議会AIと国庫回復補正は不変。
- `node verification/finance-balance-probe.cjs`：3種類の固定条件・5案・84か月までの3か月刻み。戦況は人工的に指定するため実戦試遊ではない。
- `node verification/beta10_bounded_ai_campaign.cjs --player=PATRIOT --seed=11 --months=6 --profile=current --tag=prefix --out=validation/finance/balance_dec10 --checkpoint-out=validation/finance/balance_dec10/PATRIOT.snapshot.json --details=1`
- 上の共通セーブがまだ支援未受給の場合のみ、`--months=12 --resume=validation/finance/balance_dec10/PATRIOT.snapshot.json --profile=reduced --tag=reduced` に変更して分岐試験（`--checkpoint-out` は削除）。王党派先手seed29も同様。ほかのprofileはcurrent/increased/early/delayed。
- `python verification/finance-balance-summary.py validation/finance/balance_dec10`：初回支援、交付、通常議会予算、支出、資金低下、★・州票・信任・戦意・命令等の集計。18か月の比較完走判定を含む。
- 詳細ログと状態スナップショットは開発側だけ、配布には含めない。候補変更は本体に混入しない。
