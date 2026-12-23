cask "tunebar" do
  version "0.2.5"
  sha256 "b0e0a25ad8b43f768e0473dd099e65c365335a580867c3cd904a5ec444081b11"

  url "https://github.com/yshrkume/tunebar/releases/download/v#{version}/TuneBar-#{version}-arm64.zip"
  name "TuneBar"
  desc "YouTube Music player for the menu bar"
  homepage "https://github.com/yshrkume/tunebar"

  depends_on arch: :arm64

  app "TuneBar.app"
end
