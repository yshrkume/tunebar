# System CA mitigation

`scripts/harden-system-ca.py` removes emSign ECC Root CA - G3 and AAA Certificate Services from
the CLI bundle `/etc/ssl/cert.pem`, per [Apple's advisory](https://support.apple.com/en-us/149555).
It keeps a backup and does not change Keychain trust. A macOS update can restore the bundle, so
rerun the dry run after each update until Apple ships the fix:

```sh
python3 scripts/harden-system-ca.py --dry-run
sudo /usr/bin/python3 scripts/harden-system-ca.py
```
