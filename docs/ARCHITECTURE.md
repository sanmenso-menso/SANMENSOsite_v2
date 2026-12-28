# Architecture

## Overview

SANMENSOsite_v2は、SANMENSOの作品・活動・連絡先を公開するReact製portfolio siteである。GitHubをSource of Truthとし、Viteで開発・test・production buildを行う。

## Application

- entrypoint: `src/main.jsx`
- 従来サイトと独立ポートフォリオの振り分け: `src/AppShell.jsx`
- 従来サイトのroute構成と画面遷移: `src/App.jsx`
- page本体の遅延読み込みと先読み: `src/pageLoaders.js`
- WORKSの作品データ: `src/constants.js`、リンクと曲: `src/data/`、サイト共通の設定: `src/config/site.js`
- page単位のUI: `src/pages/`
- 再利用UIと演出: `src/components/`
- route、作品filter、transition等の純粋logic: `src/utils/`
- 公開画像とhosting設定: `public/`

React Routerがclient-side routingを担い、Framer Motionが画面遷移と主要なmotionを担う。`/secret` は演出上の公開隠しpageであり、認証境界ではない。

`AppShell` は従来サイトとポートフォリオの必要な側だけを読み込む。Framer Motionと作品データを `AppShell` や `PortfolioPage` から静的importしない（`tests/loading-boundaries.test.js` で確認する）。従来サイトでは `App.jsx` とpage本体を同時に取得し、読み込みの往復を増やさない。

公開すると前の版の `assets/` は消えるため、開いたままのtabから別のpageへ移ると読み込みに失敗する。遅延読み込みには `lazy` を直接使わず `src/utils/lazyWithReload.js` を通し、失敗したら1度だけ自動で再読み込みする。同じ版では繰り返さず（sessionStorageに版ごとに記録する）、それでも失敗したとき、offlineのとき、記録できないときは `AppErrorBoundary` のエラー画面を表示する。先読み（`preloadPage`）の失敗では再読み込みしない。

`numunumu` の連続キー入力で有効になるnumu modeは `NumunumuContext` がsession内の全routeへ共有する。状態は永続化せず、browser reloadで通常表示へ戻る。

WORKSはidの大きい順を新しい順として並べる。あとから追加する以前の作品には、新しいidと一緒に `order`（前後の作品のidの間の値）を付け、本来の時期に並べる。

WORKSのFLOW表示は同一作品列を前後へ連結し、scroll位置を循環させて自動再生と手動のdrag、swipe、短い慣性移動、keyboard操作を両立する。操作可能な作品cardは中央の1列だけとし、前後の複製は読み上げとfocusの対象外にする。

WORKSの射的modeはFLOW表示上だけで動作する一時的なgame UIである。filter状態にかかわらず全category・全project typeを景品として表示し、高さと傾きを揃えたまま動き続ける。中央固定の照準へ弾丸が到達した時点で命中を判定し、左右への命中は景品を反対方向へずらすだけで再射撃でき、中央命中だけが景品を落として加点する。得点はORIGINAL 400点、CLIENT 600点をbaseとし、横断属性ごとに100点を加算する。高得点の景品ほど小さく、上下に浮遊して難易度が上がる。scoreと命中状態はmode終了時にresetし、終了後は最終scoreを一時表示する。

WORKSの作品panelは主categoryに対応する面色を持ち、複数categoryの作品は対応色のgradientで示す。project typeはORIGINALを赤い二重枠、CLIENTを青い二重枠で区別する。文字badgeも併用し、色だけに意味を依存させない。長いtitleは文字数に応じて段階的に縮小し、thumbnailの縦横比を固定して作品画像の視認性を保つ。固定高のFLOW panelはtitleを最大3行、説明文を最大2行とし、tagとREAD MOREを含めてpanel内へ収める。全文は作品詳細で表示する。

射的modeでは複製を含む景品のREAD MOREから作品詳細を開ける。詳細表示中はレーン移動・浮遊・発射を停止し、閉じるとscoreと景品状態を維持して再開する。飛翔中と落下済み景品のREAD MOREは無効化する。命中判定は照準と景品の矩形座標を比較し、page scrollによって照準が画面外になっても判定を維持する。スマホのscoreはレーン左下、発射操作の上へ配置する。

LINKSの壁は、削った面積が `src/utils/scratchWall.js` の `BREAK_COVERAGE` に達すると壊れる。移動の回数や画面の更新頻度には依存しない。裏ページは壁をわざわざ削りきろうとする人がたまたま見つけるくらいを狙い、リンクを探すだけでは壊れない幅と割合にしている。HOMEのCubeを離したときの勢いとドラッグ直後のclickの扱いは `src/utils/cubeDrag.js` が担う。

従来サイトは全体を1つの箱とみなす。HOMEが箱の正面で、WORKS、CONTENTS、CONTACT、LINKSの順に奥へ仕切りが並び、LINKSの壁の穴を抜けた先の `/secret` は、箱が浮かぶ宇宙になる。宇宙から戻るときは、後ろ向きのまま壁の穴を抜け、ふだんより長く伸ばした箱の中を手前のページまで一気に引いていく。伸ばす長さは `DEFAULT_DEPTH_SETTINGS` の `rewind` で決める。並び順と移動の種類は `src/utils/routeDepth.js`、各ページと箱の形は `src/utils/boxMoves.js` が、移動の進み具合（0から1）だけから計算する。3D空間は使わず、遠いものほど小さくする割り算だけで奥行きを出す。`RouteSheet` が仕切りとしてページを動かし、`BoxStage` が移動中だけ箱の内側と、宇宙から戻るときに抜けてくる奥の壁を描く。

裏ページの宇宙は、生のWebGLで描く1枚のcanvasで、LINKSの壁の穴からも同じものが見える。`src/utils/spaceShader.js` が見え方（回路と流れる信号、画素の星、網点の星雲）、`src/utils/spaceView.js` が移動の進み具合に応じた位置と速さ、`src/utils/space.js` がcanvasの受け渡しと描画を担う。描画が追いつかない環境では画素を自動で粗くし、WebGLが使えない環境では `SpaceView.css` の動かない網点の星空を表示する。動きを減らす設定では、見え方が変わったときだけ描き直す。

LINKSの壁が壊れると、相互リンクのバナーは破片と一緒に穴の奥へ飛んでいって消え、穴の中央に `/secret` へ進むボタンが出る（穴のどこを押しても進める）。飛んでいったバナーは、裏ページを開くと画面の外側から1枚ずつゆっくり漂ってくる。ウィンドウや文字の後ろを横切って外へ抜けると、また別の外側から漂ってくる（動きを減らす設定では、横切らずに止まっている）。位置と動きは `src/utils/spaceBanners.js` が、裏ページを開いてからの秒数と画面の大きさだけから計算する。裏ページのバナーは飾りで、押せず、読み上げの対象にもしない（リンクはLINKSにある）。

LINKSの壁の割れ方は `src/utils/wallFracture.js` が決める。乱数は固定で、穴の輪郭は抜け落ちる破片の境目と同じ線になるため、破片・穴・ページ移動の形が必ずそろう。破片とリンクの動き（`src/utils/wallDebris.js`）は壊れてからの秒数だけで決まり、壁を戻すときは同じ動きを逆に進める。描画は `src/utils/wallPainter.js`、粉や苔のかけらは `src/utils/wallDust.js`、全体の進行は `src/components/ConcreteWall.jsx` が担う。

HOMEとWORKSの間では、両ページのCubeを隠し、`CubeFlight` が1つのCubeだけをページの外で飛ばす。両端で各ページのCubeとぴったり重なるよう、位置、大きさ、向き、遠近を `src/utils/cubeFlight.js` で補間する。Cubeの6面は `preserve-3d` にまとめず、面ごとに変形する。まとめると、ページの拡大縮小中に黒い線が走ることがある。

メニューの上には、ペットのぬむぬむとんかつ（`src/components/Pet.jsx`）が住む。`/secret` と404には出さない。絵は `src/data/petDrawing.js`、行動は `src/utils/petBrain.js`、避けるものの検出は `src/utils/petObstacles.js` が担い、絵を描き替えるときは `petDrawing.js` だけを直す。0.15秒ごとに今のページの文字と操作部品の位置を調べ、重ならない高さまでメニューの裏に潜る。文字が画像や箱に入っていて文字の範囲だけでは足りないときは、その要素に `data-pet-avoid` を付ける。さわると出る「おやすみ」で動きを止められ、`localStorage` の `pet-resting` に記録する。動きを減らす設定では歩かない。ページの移動中は、移動の進み具合に合わせて踏み切りから着地まで1回で跳ぶ（`src/utils/petLeap.js`）。`/secret` へ進むときはメニューが先に消えるため、`PetLeap` が引き継いで壁の穴へ飛び込み、戻るときは穴から飛び出してメニューに着地する。ときどき画面の奥へ潜り込み、`RouteSheet` の紙と中身の間（`data-pet-depth`）を小さくなって歩く。道のりは `src/utils/petDive.js` が決め、奥で文字や箱に隠れずに見える場所がないページでは潜り込まない。

## Build and deployment assets

Viteが `dist/` を生成する。`public/_redirects` は既知のSPA routeをURLを維持したままroot documentへproxyする。postbuildの `scripts/build-404.js` がコンパイル済みentryから `dist/404.html` を生成し、未知のpathはCloudflare Pages標準の404 responseとReactの従来の404演出を両立する。404のentryはnoindexであり、canonicalを持たない。`public/404.html` はビルド前のfallbackとして残す。`public/_headers` はresponse header設定に使う。画像最適化は `scripts/` の既存Node scriptで扱う。

独立ポートフォリオは `/portfolio` がAboutトップ、`/portfolio/works` が案件一覧、`/portfolio/contact` が問い合わせフォーム。従来のトップと `/works` は維持する。公開データはスプレッドシートからコマンドで生成する `public/data/portfolio.json` に限り、管理メモや非公開行は含めない。詳細は `PORTFOLIO.md` を参照。

問い合わせの `/api/contact` のみPages Functionsを実行する。秘密キーは本番のSecretに保存し、クライアントへ渡さない。送信先はサーバー内で固定し、同一origin・入力長・Turnstileのhostname/actionを検証した後にResendへ送信する。構成と実メール確認手順は `CONTACT-SETUP.md` を参照。

Tailwind CSS 4のPostCSSプラグインを使う。旧版の依存にあった既知の脆弱性を解消し、`src/tailwind-compat.css` で従来の色・border・placeholder・小さいshadow/radius/blurを維持する。

## Validation

- Vitest / jsdom: unit、component、route、content integrityのtest
- ESLint: JavaScript / JSX lint
- TypeScript compiler: `jsconfig.json` に基づくtypecheck
- Prettier: repositoryで明示された対象のformatter check
- Vite: production build
- npm audit: dependency vulnerability確認

## Runtime management

`mise.toml` と `mise.lock` がdevelopment runtimeのSource of Truthである。

- Node 24.11.1
- Python 3.12.10
- Windows x64
- macOS arm64

Nodeはapplicationとproject validationに使用する。Pythonはenvironment doctorとそのunit testsにのみ使用し、application runtimeへ組み込まない。Agentやautomationは `mise exec -- <command>` を優先する。

## Agent Protocol

- 共通作業規則: `AGENTS.md`
- risk別process: `docs/WORKFLOW.md`
- environment diagnosis: `scripts/doctor.py`
- runtime lock: `mise.toml` / `mise.lock`
- 重要判断: `docs/DECISIONS.md`
- 製品境界: `docs/PRODUCT.md`
