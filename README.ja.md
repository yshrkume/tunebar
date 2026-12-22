<h1 align="center">TuneBar</h1>

<p align="center">
  <strong>Mac のメニューバーで YouTube Music を再生</strong><br>
  曲を選んだら、クリックで作業に戻れます。Raycast やターミナルからも操作できます。
</p>

<p align="center"><a href="#インストール">インストール</a> · <a href="https://github.com/yshrkume/tunebar/raw/refs/heads/main/.github/assets/demo.mp4">10秒のデモ</a> · <a href="README.md">English</a></p>

<p align="center"><img src=".github/assets/search.png" width="200" hspace="6" alt="lofi piano の検索結果"> <img src=".github/assets/lofi.png" width="200" hspace="6" alt="TuneBar での再生画面"></p>

## インストール

現行 macOS 向けの無料の非公式アプリです。配布版は Apple Silicon 用です。アドホック署名のみで Apple の公証を受けておらず、手元の Gatekeeper の判定は拒否でした。ブロックされた場合は保護設定を維持し、[ソースからビルド](README.md#build-from-source)してください。

1. [TuneBar 0.2.3（DMG、7 MB）](https://github.com/yshrkume/tunebar/releases/download/v0.2.3/TuneBar-0.2.3-arm64.dmg) と [SHA-256 ファイル](https://github.com/yshrkume/tunebar/releases/download/v0.2.3/TuneBar-0.2.3-arm64.dmg.sha256) をダウンロードします。
2. `cd ~/Downloads && shasum -a 256 -c TuneBar-0.2.3-arm64.dmg.sha256` でファイルの一致を確認します。失敗した場合は中止してください。
3. DMG を開き、左の **TuneBar** を右の **アプリケーション** フォルダへドラッグします。更新時は先に TuneBar を終了し、Finder で「置き換える」を選びます。
4. ディスクを取り出し、アプリケーションから TuneBar を開きます。メニューバーにヘッドホンのアイコンが表示されます。Dock には表示されません。

## ログイン前に試す

Finder から開き、`lofi piano` で検索して公開プレイリストを再生します。メニューバーのアイコンで表示を切り替え、右クリックで再読み込みや自動起動の設定ができます。利用できる曲は地域などで異なります。

YouTube Music を WebView に表示するため、Google にリクエストが送られます。再生制御や広告の非表示・スキップには[スクリプト](src/scripts)を使います。再読み込み後もログイン状態は残ります。

起動中に次のコマンドで再生と一時停止を切り替えられます。

```sh
/Applications/TuneBar.app/Contents/MacOS/tunebar --remote toggle
```

削除するには必要に応じてログアウトし、Launch at Login をオフにして終了後、アプリをゴミ箱に移します。WebKit のデータとバックアップは残ります。

便利だったら [GitHub でスター](https://github.com/yshrkume/tunebar) を付けていただけるとうれしいです。
