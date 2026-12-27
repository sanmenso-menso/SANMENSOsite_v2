# Product

## Purpose

SANMENSOsite_v2は、SANMENSOの作品、活動、関連content、連絡先を視覚的な演出とともに公開するportfolio siteである。

## Primary experiences

- HOMEでartist identity、背景演出、更新案内を伝える。
- WORKSで作品を一覧し、`Music`、`Visual`、`Live & Culture` のcategoryと `Original` / `Client` のproject typeでfilterできる。複数分野の成果物がある実績は複数categoryへ掲載する。
- ラジオ・取材・インタビューと共同制作は、主categoryを増やさず `Appearance` / `Press` と `Collaboration` の横断属性で示す。
- ページの中身が、背景と同じ色の空間のあちこちに浮かんでいるように見せ、ページの移動を、次のページへ振り向いて駆け寄る動きとして見せる。ページが板のように立っては見えないようにする。奥行きは表現にとどめ、3D空間として歩き回れるようにはしない。
- HOMEとWORKSの往復を連続したvisual transitionとして提供する。同じCubeが途切れずに両ページを行き来する。
- CONTENTS、LINKS、CONTACTから追加情報と外部導線を提供する。
- reduced motionを含む利用環境へ配慮する。

## Product boundaries

- 公開siteであり、秘密情報や個人情報を配布しない。
- LINKSの壁を削りきると穴が開き、その向こうに `/secret` の電子の宇宙が見える。宇宙の色はサイト共通の緑・赤・黄を使う。穴の中央には `/secret` へ進むボタンが出る。飛んでいった相互リンクのバナーは `/secret` の背景を横切りながら漂い続ける飾りになる。リンクとして開けるのはLINKSだけ。
- `/secret` は入力演出で到達できる隠しpageだが、security上の秘密領域ではない。
- repository内の音源、画像、その他の公開資産は製品表現に必要な範囲で節度を持って扱う。
- 不要な制作metadataを公開物やGit履歴へ追加しない。

## Success criteria

- HOME、更新案内、WORKS、作品filter、主要navigationが意図どおり動作する。
- production buildが成功し、static hostingでdirect routeを処理できる。
- console errorや明らかなlayout崩れがない。
- Windows x64とmacOS arm64で同じproject runtimeを再現できる。
