# Export report: complete tutorial

Measured on the finished file with ffprobe and ffmpeg, 28 December 2026.

|          | Value                                                              |
| -------- | ------------------------------------------------------------------ |
| File     | `CONFPAY_COMPLETE_PRODUCT_TUTORIAL.mp4`                            |
| Length   | 16 min 12.7 s                                                      |
| Picture  | 1920 × 1080, 30 frames per second, 29,181 frames                   |
| Video    | H.264 High, yuv420p, 0.62 Mbit/s                                   |
| Sound    | AAC, 48 kHz, stereo, 165 kbit/s                                    |
| Loudness | -15.1 LUFS, true peak -0.5 dBFS                                    |
| Size     | 96.4 MB                                                            |
| SHA-256  | `3869be7ad2770eaf9c89e02df3f36ab46e8dd29408d77c305ca5817de6e2d37a` |

## Checked

- Decoded from the first to the last frame: no errors
- Black stretches of 0.4 s or more: none
- Silent stretches of 2 s or more: none
- The whole film was looked at in stills, one every 4 seconds, and critical moments one by one
- The narration was turned back into text by a speech recogniser and compared with the script: the same words
- Every call-out was compared with the picture under it. One, in chapter 13, drifted when the page scrolled. That part was rendered again
- No password, key, recovery phrase or e-mail address is visible. Wallet addresses are test wallets

Loudness is for online video, where about −14 LUFS is usual. Nobody but its makers has reviewed this film.

## Notes

This copy is compressed, because GitHub refuses files over 100 MB. The full-quality export of the same film, 359 MB, was handed to the owner for uploading to YouTube. To make it again, render `project-tools/edit/v2.py`.
