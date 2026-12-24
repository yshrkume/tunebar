<h1 align="center">TuneBar</h1>

<p align="center">
  <a href="https://github.com/yshrkume/tunebar/actions/workflows/ci.yml"><img src="https://github.com/yshrkume/tunebar/actions/workflows/ci.yml/badge.svg?branch=main&amp;event=push" alt="テストと依存関係の監査"></a>
  <a href="https://github.com/yshrkume/tunebar/actions/workflows/package.yml"><img src="https://github.com/yshrkume/tunebar/actions/workflows/package.yml/badge.svg?branch=main&amp;event=push" alt="配布パッケージの検証"></a>
</p>

<p align="center">
  <strong>Mac のメニューバーで YouTube Music を再生</strong><br>
  作業中も音楽を流したまま、Raycast やターミナルから操作できます。
</p>

<p align="center"><a href="#インストール">Mac 版をダウンロード</a> · <a href="https://github.com/yshrkume/tunebar/raw/refs/heads/main/.github/assets/demo.mp4">10秒のデモ</a> · <a href="README.md">English</a></p>

<p align="center"><img src=".github/assets/search.png" width="200" hspace="6" alt="lofi piano の検索結果"> <img src=".github/assets/lofi.png" width="200" hspace="6" alt="TuneBar での再生画面"></p>

## インストール

TuneBar は macOS 向けの無料の非公式アプリです。配布版は Apple シリコン搭載の Mac 用です。

**[TuneBar をダウンロード](https://github.com/yshrkume/tunebar/releases/download/v0.2.5/TuneBar-0.2.5-arm64.dmg)** · DMG

1. DMG を開き、**TuneBar** を **アプリケーション** フォルダにドラッグします。更新時は先に TuneBar を終了し、Finder で「置き換える」を選びます。
2. ディスクを取り出し、アプリケーションから TuneBar を開きます。メニューバーのヘッドホンが目印です。Dock には表示されません。

<details>
<summary>SHA-256 で DMG を検証する</summary>

[チェックサム](https://github.com/yshrkume/tunebar/releases/download/v0.2.5/TuneBar-0.2.5-arm64.dmg.sha256) を DMG と一緒に「ダウンロード」に保存します。ターミナルで次のコマンドを実行し、`OK` と表示された場合のみ先に進んでください。

```sh
cd ~/Downloads && shasum -a 256 -c TuneBar-0.2.5-arm64.dmg.sha256
```

</details>

<details>
<summary>Homebrew でインストールする</summary>

アプリケーションに TuneBar がないことを確認し、[Cask の内容](Casks/tunebar.rb)を信頼できる場合のみ実行してください。

```sh
brew tap yshrkume/tunebar https://github.com/yshrkume/tunebar.git
brew trust --cask yshrkume/tunebar/tunebar
brew install --cask yshrkume/tunebar/tunebar
```

</details>

## 曲を再生する

**lofi piano** で検索し、公開プレイリストを再生してみてください。地域や YouTube Music の利用条件によっては、ログイン前でも試せます。

- プレイヤーの外をクリックすると画面が隠れます。メニューバーのヘッドホンをクリックするか、Finder から開くと再表示できます。
- Mac のメディアキーで再生を操作できます。ヘッドホンを右クリックすると、再読み込み、ログイン時の自動起動、ピクチャ・イン・ピクチャ、終了を選べます。

### Raycast

1. [Raycast 用コマンド](https://raw.githubusercontent.com/yshrkume/tunebar/814312886e9cd55cc0e21840ed93347ca323a9fd/raycast/TuneBar-Raycast.zip)をダウンロードして展開し、**TuneBar** フォルダを保管したい場所に移動します。
2. Raycast の設定で **Extensions** → **Scripts** → **Add Script Directory** を選び、展開したフォルダを指定します。
3. TuneBar で曲を再生し、Raycast で **TuneBar** を検索します。**Play/Pause**、**Play**、**Pause**、**Next Track**、**Previous Track** にそれぞれショートカットを割り当てられます。

`/Applications` にインストール済みの TuneBar を、プレーヤーを開かずに操作できます。[スクリプトの内容を確認する](scripts/package-raycast.py)。

### ターミナル

TuneBar の起動中に次のコマンドで再生と一時停止を切り替えます。

```sh
/Applications/TuneBar.app/Contents/MacOS/tunebar --remote toggle
```

`toggle` の代わりに `play`（再生）、`pause`（一時停止）、`next`（次の曲）、`previous`（前の曲）も指定できます。

## プライバシー

TuneBar は [YouTube Music](https://music.youtube.com/) を WebKit で表示するため、Google にリクエストが送られます。再読み込み後も Cookie とログイン状態は残ります。再生制御や広告の非表示、動画広告のスキップには[スクリプト](src/scripts)を使います。

## アンインストール

必要に応じてログアウトし、**Launch at Login** をオフにして TuneBar を終了します。アプリをゴミ箱に移すか、Homebrew 版なら `brew uninstall --cask yshrkume/tunebar/tunebar` を実行します。WebKit のデータとバックアップは Mac に残ります。

## ソースからビルド

Xcode Command Line Tools、Rust 1.92 以上（rustfmt と Clippy を含む）、[.node-version](.node-version) に記載の Node.js を用意します。起動中の TuneBar は先に終了してください。

```sh
git clone https://github.com/yshrkume/tunebar.git
cd tunebar
npm ci
npm run check
npm run tauri build -- --bundles app -- --locked
./install.sh --dry-run
./install.sh
```

インストーラは署名を検証し、既存のアプリがあれば `~/Library/Application Support/TuneBar/Backups` にバックアップします。

## 開発に参加する

[不具合の報告](https://github.com/yshrkume/tunebar/issues)には macOS のバージョンと再現手順を添えてください。[開発者ガイド](CONTRIBUTING.md) · [MIT ライセンス](LICENSE)

便利だったら [GitHub でスター](https://github.com/yshrkume/tunebar) を付けていただけるとうれしいです。
