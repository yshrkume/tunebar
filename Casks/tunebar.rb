cask "tunebar" do
  version "0.2.1"
  sha256 "157369d824828791b3bbcbfa7f75aa0babe7666b68af9d30e0cffd1fd1170ae1"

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
