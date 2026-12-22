# TuneBar で YouTube Music を Mac のメニューバーから操作する

曲を探して再生したら、作業中のウインドウをクリック。プレーヤーが隠れても音楽は続きます。Raycast やターミナルからも操作できます。

[10秒のデモ](.github/assets/demo.mp4) · [English](README.md)

<img src=".github/assets/menu-player.png" width="200" alt="曲を一時停止した TuneBar の再生画面">

## インストール

現行 macOS 向けの無料の非公式アプリです。配布版は Apple Silicon 用です。アドホック署名のみで Apple の公証を受けておらず、手元の Gatekeeper の判定は拒否でした。ブロックされた場合は保護設定を維持し、[ソースからビルド](README.md#build-from-source)してください。

1. [TuneBar 0.2.1（ZIP、7 MB）](https://github.com/yshrkume/tunebar/releases/download/v0.2.1/TuneBar-0.2.1-arm64.zip) と [SHA-256 ファイル](https://github.com/yshrkume/tunebar/releases/download/v0.2.1/TuneBar-0.2.1-arm64.zip.sha256) をダウンロードします。
2. `cd ~/Downloads && shasum -a 256 -c TuneBar-0.2.1-arm64.zip.sha256` でファイルの一致を確認します。失敗した場合は中止してください。
3. ZIP を展開し、起動中の TuneBar を終了してからアプリケーションフォルダに移します。

## ログイン前に試す

Finder から開き、`lofi piano` で検索して公開プレイリストを再生します。メニューバーのアイコンで表示を切り替え、右クリックで再読み込みや自動起動の設定ができます。利用できる曲は地域などで異なります。

YouTube Music を WebView に表示するため、Google にリクエストが送られます。再生制御や広告の非表示・スキップには[スクリプト](src/scripts)を使います。再読み込み後もログイン状態は残ります。

起動中に次のコマンドで再生と一時停止を切り替えられます。

```sh
/Applications/TuneBar.app/Contents/MacOS/tunebar --remote toggle
```

削除するには必要に応じてログアウトし、Launch at Login をオフにして終了後、アプリをゴミ箱に移します。WebKit のデータとバックアップは残ります。

便利だったら [GitHub でスター](https://github.com/yshrkume/tunebar) を付けていただけるとうれしいです。
