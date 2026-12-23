cask "tunebar" do
  version "0.2.4"
  sha256 "14918c08fdcb1b57df0d2c1329c714f48afc1f1397866476f7b10fe39efcec9b"

  url "https://github.com/yshrkume/tunebar/releases/download/v#{version}/TuneBar-#{version}-arm64.zip"
  name "TuneBar"
  desc "YouTube Music player for the menu bar"
  homepage "https://github.com/yshrkume/tunebar"

  depends_on arch: :arm64

  app "TuneBar.app"
end
