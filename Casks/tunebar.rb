cask "tunebar" do
  version "0.2.2"
  sha256 "5000490b1e4db581b3c8849fde57759846f107645250474c2a004507541b452c"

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
