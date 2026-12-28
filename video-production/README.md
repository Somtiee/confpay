# Videos

Three separate films. Each has its own folder, its own edit and its own `EXPORT_REPORT.md`.

| Film                                       | For                    | File                                                                                         |
| ------------------------------------------ | ---------------------- | -------------------------------------------------------------------------------------------- |
| [Hackathon demo](./01-hackathon-demo)      | Judges                 | `CONFPAY_HACKATHON_DEMO.mp4`, under 3 minutes                                                |
| [Complete tutorial](./02-product-tutorial) | People who will use it | `CONFPAY_COMPLETE_PRODUCT_TUTORIAL.mp4`, 16 minutes, 15 chapters                             |
| [Launching soon](./03-launch-trailer)      | Everyone               | `CONFPAY_LAUNCHING_SOON_TRAILER.mp4`, 42 seconds, and an upright version composed separately |

## What is real in them

- Every app screen was recorded on https://confpay.vercel.app on 28 December 2026, in Chromium with the real MetaMask extension.
- The company and the people are invented. The money is test money. The transactions are real ones on BNB Smart
  Chain testnet, listed in [TESTNET_EVIDENCE.md](../docs/TESTNET_EVIDENCE.md#the-videos).
- Waiting times are shortened. Where a shot runs clearly faster than life, it says "Sped up".
- The mouse pointer is drawn by the browser during the recording, so that it is easier to follow.
- Drawings that explain an idea say "Illustration" or "Simplified diagram", and use invented figures.
- The public record of a payment was read from a BNB testnet node and laid out for the film. The explorer asked our recording
  browser to prove that it is human, and we did not work around that.
- One recording was made twice, because it uncovered a mistake in the copilot. The app was corrected first. It is in the
  [feature verification matrix](./02-product-tutorial/feature-verification-matrix.xlsx).

## Voice, music and rights

- **Voice:** synthetic, "af_heart" of [Kokoro 82M](https://huggingface.co/hexgrad/Kokoro-82M) (Apache 2.0), run on our own machine. It
  imitates nobody.
- **Music and sound effects:** written for these films as code in `project-tools`. No samples, nothing licensed from others.
- **Fonts:** Funnel Display, Funnel Sans and JetBrains Mono (SIL Open Font License). **Icons:** Lucide (ISC).
- **Logo:** the official files, unchanged.
- MetaMask's window and fox appear because the wallet is part of the recording. BNB Chain and Zama are named as the technology used. None
  of them has endorsed CONFPAY.

## Changing a film

`project-tools` is the editor. The films are described in text, so a change is a changed line.

| To change                              | Edit                                                       |
| -------------------------------------- | ---------------------------------------------------------- |
| Words, order, timing, zooms, call-outs | `project-tools/edit/v1.py` (demo), `v2.py` (tutorial)      |
| Drawings                               | `project-tools/edit/cards.html`                            |
| Music, effects, loudness               | `project-tools/edit/mix.py`, `project-tools/film/score.py` |
| The trailer                            | `project-tools/film/trailer.html`                          |

It needs Python 3 with numpy, scipy, soundfile, Pillow, opencv and sherpa-onnx, Node.js with Playwright, ffmpeg and tesseract. The voice
model goes to `project-tools/tts/model`; the spoken sentences are included, so it is needed only for new words. Then, in
`project-tools/edit`:

```bash
python film.py v1 out/v1.mp4 all
```

Rendering a part of the tutorial from this folder alone was tried, and works.

`source-recordings` has the 40 recordings that were used, as filmed, at full size and without sound, and the pointer's
track beside each one. They are compressed copies. The films were cut from the uncompressed ones, 1.3 GB, which are too
large for GitHub.
