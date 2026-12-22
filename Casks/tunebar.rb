cask "tunebar" do
  version "0.2.3"
  sha256 "2b2e8ed510c0469cb0c9e746e5e6b13bf814f22a4cc51f22cfd3e26f76d706b8"

  url "https://github.com/yshrkume/tunebar/releases/download/v#{version}/TuneBar-#{version}-arm64.zip"
  name "TuneBar"
  desc "YouTube Music player for the menu bar"
  homepage "https://github.com/yshrkume/tunebar"

  depends_on arch: :arm64

  app "TuneBar.app"

  caveats <<~EOS
    TuneBar is ad-hoc signed and has not been notarized by Apple.
    If macOS blocks it, keep Gatekeeper enabled and build from source.
  EOS
end
