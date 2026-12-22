cask "tunebar" do
  version "0.2.0"
  sha256 "bd3e69d193ddaec96834c4b64bd43de4ecbf83320edd3d4f12dd709f9d45b030"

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
